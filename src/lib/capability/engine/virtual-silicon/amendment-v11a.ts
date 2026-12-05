/**
 * Virtual Silicon V1.1 amendment A: offline policy.
 * The sealed V1.1 preregistration (its hash, fixture, and NOT MET verdict) stays exactly as recorded.
 * This amendment is a new, separately sealed preregistration with revised accounting: the strategy decision is
 * made once, offline, on its own fresh calibration seeds, and frozen per workload family before any held-out run.
 * Held-out workloads run only the frozen path and are charged nothing for deciding, consulting, dispatching, or
 * writing back. Every policy cost is booked to a one-time ledger reported separately.
 * Software operation counts only. No new architectural level. Imports V0 through V1.1 unchanged.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { seal, sha256Text, stableJson } from "../hash";
import { round12, type Verdict } from "./benchmark-v02";
import { MEMORY_OP_UNIT_COST, PROXY_PRICE_LABEL, SOFTWARE_OP_UNIT_COST } from "./benchmark-v03";
import { SCP_STUB_KIND, SCP_STUB_LABEL } from "./skip-recovery";
import { futureProbeFor, UNIQUES_PER_SEED } from "./suite";
import { CELL_COUNT, CELLS_PER_CHILD, CHILD_COUNT } from "./cluster-v08";
import { featuresForUnit, type ResidueProfile } from "./suite-v08";
import { WORKLOADS as V10_FAMILIES, type CellInputV10, type V10Task } from "./suite-v10";
import { CLOSED_FORM_RULE } from "./closed-form-v10";
import { FROZEN_FILE_LIST as V11_FROZEN_FILE_LIST, V11_FIXTURE_PATH, V11_PREREG_PATH, v10ParityAgainstFixture } from "./benchmark-v11";
import { CANDIDATE_ARMS, atMost, measureTasks, unlockDriver, type ArmId, type ArmRecord, type CandidateArm } from "./driver-v11";
import {
  CONSULT_GATE_OPS,
  CONSULT_LOOKUP_OPS,
  CONSULT_VERIFY_OPS,
  DECISION_OPS,
  EXPERIENCE_CONDITION,
  EXPERIENCE_GENERATION,
  EXPERIENCE_RULE,
  ExperienceStore,
  SELF_CERTIFY_RULE,
  WRITE_BACK_OPS,
  tieBreakMinimum,
  type ExperienceRecord,
} from "./experience-v11";
import { EPOCHS_PER_RUN, FRESH_SEEDS as V11_FRESH_SEEDS, HELD_OUT_ORDER, RUNS, TASKS_PER_EPOCH, TASKS_PER_RUN, workloadSignature, type FamilyId } from "./suite-v11";

export const V11A_FIXTURE_PATH = "fixtures/capability/virtual-silicon-v1.1-amendment-a.json";
export const V11A_PREREG_PATH = "fixtures/capability/virtual-silicon-v1.1-amendment-a-prereg.json";
export const V11A_REPLAY_COMMAND = "npm run virtual-silicon:v1.1a-benchmark";
export const V11A_CHECK_COMMAND = "npm run check:virtual-silicon-v1.1a";
/** The commit that recorded the original sealed V1.1 run. The amendment check proves its files are unchanged. */
export const V11_ORIGINAL_COMMIT = "9451ab7925a690e0c5c166c89e4bc833d9bf0ea4";

// ---------------------------------------------------------------------------
// Schedule: one calibration instance per family, then the six held-out instances, all on new fresh seeds

export const SEED_BASE_A = 13521011;
export const SEED_STEP_A = 12;
export const CALIBRATION_FAMILIES = ["repeat-cycle", "hot-cold", "no-repeat", "cross-run"] as const satisfies readonly FamilyId[];
export const HELD_OUT_A = HELD_OUT_ORDER;

function family(id: FamilyId) {
  const found = V10_FAMILIES.find((item) => item.id === id);
  if (!found) throw new Error(`missing family ${id}`);
  return found;
}
const seedCount = (id: FamilyId) => family(id).hotSeeds.length + family(id).coldSeeds.length;
const INSTANCES = [
  ...CALIBRATION_FAMILIES.map((id) => ({ id: `calibration:${id}`, family: id as FamilyId, phase: "calibration" as const })),
  ...HELD_OUT_A.map((item) => ({ id: item.id as string, family: item.family as FamilyId, phase: "held-out" as const })),
];

export function seedsForA(instanceId: string): readonly number[] {
  let offset = 0;
  for (const item of INSTANCES) {
    const count = seedCount(item.family);
    if (item.id === instanceId) return Array.from({ length: count }, (_, k) => SEED_BASE_A + SEED_STEP_A * (offset + k));
    offset += count;
  }
  throw new Error(`missing instance ${instanceId}`);
}

export const FRESH_SEEDS_A: readonly number[] = INSTANCES.flatMap((item) => [...seedsForA(item.id)]);

export type V11ATask = V10Task & { readonly instance: string; readonly phase: "calibration" | "held-out" };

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

/** Same construction as the V1.0 and V1.1 family builders, with the instance's own seeds. */
function buildInstanceA(instanceId: string): readonly V11ATask[] {
  const item = INSTANCES.find((entry) => entry.id === instanceId)!;
  const spec = family(item.family);
  if (UNIQUES_PER_SEED !== 4) throw new Error("unique count drifted from the V0 generator");
  const seeds = seedsForA(instanceId);
  const hot = seeds.slice(0, spec.hotSeeds.length).flatMap((seed) => spec.hotUniques.map((unique) => ({ seed, unique, role: "hot" as const })));
  const cold = seeds.slice(spec.hotSeeds.length).flatMap((seed) => [0, 1, 2, 3].map((unique) => ({ seed, unique, role: "cold" as const })));
  if (hot.length !== spec.hotPerEpoch) throw new Error(`${instanceId} hot set drifted`);
  const coldPerRun = spec.coldPerEpoch * EPOCHS_PER_RUN;
  if (cold.length !== (spec.coldAcrossRuns === "fresh" ? coldPerRun * RUNS : coldPerRun)) throw new Error(`${instanceId} cold set drifted`);
  const tasks: V11ATask[] = [];
  for (let run = 0; run < RUNS; run += 1) {
    const runCold = spec.coldAcrossRuns === "fresh" ? cold.slice(run * coldPerRun, (run + 1) * coldPerRun) : cold;
    for (let epoch = 0; epoch < EPOCHS_PER_RUN; epoch += 1) {
      const items = [...hot, ...runCold.slice(epoch * spec.coldPerEpoch, (epoch + 1) * spec.coldPerEpoch)];
      items.forEach((entry, slot) => {
        const taskIndex = tasks.length;
        const cells = cellsFor(entry.seed, entry.unique, spec.profile, taskIndex);
        tasks.push({
          workload: item.family,
          instance: instanceId,
          phase: item.phase,
          taskId: `v11a-${instanceId.replace(":", "-")}-r${run}-e${epoch}-k${slot}-s${entry.seed}-u${entry.unique}-i${taskIndex}`,
          taskIndex,
          run,
          epoch,
          slot,
          role: entry.role,
          seed: entry.seed,
          unique: entry.unique,
          signature: cells.map((cell) => cell.signature).join("|"),
          cells,
        });
      });
    }
  }
  if (tasks.length !== RUNS * TASKS_PER_RUN) throw new Error(`${instanceId} task count drifted`);
  return tasks;
}

export function buildAmendmentATasks(): Readonly<Record<string, readonly V11ATask[]>> {
  if (new Set(FRESH_SEEDS_A).size !== FRESH_SEEDS_A.length) throw new Error("fresh seeds are not unique");
  if (FRESH_SEEDS_A.some((seed) => seed === 9 || seed === 13)) throw new Error("a reserved seed was scheduled");
  if (FRESH_SEEDS_A.some((seed) => V11_FRESH_SEEDS.includes(seed))) throw new Error("an amendment seed reuses a V1.1 seed");
  const out: Record<string, readonly V11ATask[]> = {};
  const identityBySignature = new Map<string, string>();
  for (const item of INSTANCES) {
    out[item.id] = buildInstanceA(item.id);
    for (const task of out[item.id]!) {
      const identity = `${task.seed}:${task.unique}`;
      const prior = identityBySignature.get(task.signature);
      if (prior !== undefined && prior !== identity) throw new Error("two different task identities share a supercluster signature");
      identityBySignature.set(task.signature, identity);
    }
  }
  const calibrationSeeds = new Set(CALIBRATION_FAMILIES.flatMap((id) => seedsForA(`calibration:${id}`)));
  if (HELD_OUT_A.some((item) => seedsForA(item.id).some((seed) => calibrationSeeds.has(seed)))) throw new Error("calibration and held-out share a seed");
  return out;
}

// ---------------------------------------------------------------------------
// Rules

/** One-time ledger constants. Freeze: one memory word per family for the frozen choice table. */
export const FREEZE_OPS_PER_FAMILY = 1;

export const AMENDMENT_REASON =
  "The sealed V1.1 run (preregistration 3814fc8f8cdfb452f890debb2204029f896db8436ba4b4870fc1307153e611ad) is NOT MET and stays NOT MET: its policy chose the best fixed arm on 6 of 6 held-out workloads, but its pre-declared booking charged the consult, decision, dispatch, and write-back to each held-out workload, which put the autonomous arm 132 to 167 proxy numerator above that arm. The owner asked for a different deployment model: decide once, offline, and run only the chosen path on held-out work. Changing the V1.1 booking after seeing its result would be tuning, so this amendment is a new, separately sealed preregistration with new fresh seeds. The V1.1 preregistration, fixture, hash, and verdict are not edited.";
export const OFFLINE_POLICY_RULE =
  `Offline policy, pre-declared: one calibration instance per workload family (${CALIBRATION_FAMILIES.join(", ")}), on its own fresh seeds, runs the three candidates: (a) flat with V1.0's exact closed-form formulas, (b) hierarchical V1.0 with persistent memory and its gates unchanged, (c) hierarchical without memory. Eligible: bit-exact on calibration with every V0 probe and memory probe rejected and every control accepted. ONE choice per workload family is frozen: the eligible candidate with the lowest proxy cost per verified outcome (integer cross-multiplication), ties broken by lower total operations, then the order flat-closed-form, hierarchical-no-memory, hierarchical-v1.0. The choice table is frozen before any held-out task runs and is never revised during or after held-out.`;
export const HELD_OUT_RULE =
  "Held-out, pre-declared: on fresh held-out seeds, each held-out workload runs the frozen choice for its family and nothing else. The autonomous arm's held-out cost is exactly the chosen arm's measured held-out ledger. Zero decision, consult, dispatch, or write-back operations are charged to any held-out workload: the choice is bound before held-out begins, and its cost is in the one-time ledger. The three candidates and the flat reference also run on every held-out workload as fixed arms for comparison. The autonomous run is a separate execution that must reproduce the fixed arm's ledger exactly.";
export const ONE_TIME_RULE =
  `One-time ledger, pre-declared, reported separately and not part of the per-workload success condition: (1) the four calibration instances x three candidates, full measured ledgers; (2) the offline decision, ${DECISION_OPS} software operations per family; (3) freezing the choice table, ${FREEZE_OPS_PER_FAMILY} memory operation per family; (4) the offline experience write-back, performed only AFTER all held-out workloads finished, ${WRITE_BACK_OPS} memory operations per held-out workload; (5) one offline verification consult per family on the written records (${CONSULT_LOOKUP_OPS} + ${CONSULT_GATE_OPS} + ${CONSULT_VERIFY_OPS} memory operations on a hit); (6) the experience-probe harness on planted copies of the first written record. Experience write-back exists only to keep a verified record for later use; no held-out workload in this amendment reads it.`;
export const SUCCESS_RULE_A =
  "Success (amended), per held-out workload: the autonomous arm's held-out proxy numerator is at most the best fixed candidate's (auto_numerator * best_verified <= best_numerator * auto_verified), every arm is bit-exact with every outcome verified, every V0 probe and memory probe is rejected with every control accepted, every experience probe is rejected for the right reason with the control accepted, and every cost is booked either to the workload or to the one-time ledger with channels summing to totals. MET if all hold, NOT MET if a finite test fails, INSUFFICIENT_EVIDENCE if a test is not finite. Overall MET only if every held-out workload is MET, the run repeats bit-exact, and the V1.1 driver still reproduces the recorded V1.0 fixture.";
export const CONSTRUCTION_NOTE =
  "Plain note, stated before the run: with zero held-out decision cost and a correct choice, the autonomous arm equals the chosen fixed arm by construction, so the per-workload test can only fail if the frozen choice is not the cheapest verified arm on held-out. What this amendment demonstrates is that the offline policy selects the cheapest verified path and that the choice made on calibration seeds transfers to fresh held-out seeds. It does not show the hierarchy is cheaper; whether it is depends on what the policy picks.";
export const BREAK_EVEN_RULE =
  "Break-even, pre-declared and reported only: C = the one-time ledger's proxy numerator. Against each other fixed arm X, per held-out workload w, the saving is s_w = X_w - auto_w. Per workload, the number of held-out runs that repay C is ceil(C / s_w) when s_w > 0, otherwise never. Over the six-workload mix, the number of passes is ceil(C / sum of s_w) when the sum is positive, otherwise never. Total cost = C + the sum of the autonomous held-out numerators, compared with each fixed arm's held-out sum.";

const FROZEN_FILES = [
  ...V11_FROZEN_FILE_LIST,
  V11_FIXTURE_PATH,
  V11_PREREG_PATH,
  "src/lib/capability/engine/virtual-silicon/benchmark-v11.ts",
  "src/lib/capability/engine/virtual-silicon/driver-v11.ts",
  "src/lib/capability/engine/virtual-silicon/experience-v11.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v11.ts",
] as const;
export const FROZEN_FILE_LIST_A: readonly string[] = FROZEN_FILES;

function repoRoot(): string {
  return join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "..");
}

function originalV11(): { preregistrationHash: string; fixture_sha256: string; verdict: string } {
  const recorded = JSON.parse(readFileSync(join(repoRoot(), V11_FIXTURE_PATH), "utf8")) as { preregistrationHash: string; fixture_sha256: string; verdict: string };
  return { preregistrationHash: recorded.preregistrationHash, fixture_sha256: recorded.fixture_sha256, verdict: recorded.verdict };
}

// ---------------------------------------------------------------------------
// Preregistration

export function amendmentPreregistrationBody() {
  const schedule = buildAmendmentATasks();
  const order = INSTANCES.map((item) => item.id);
  const full = order.flatMap((id) => schedule[id]!.map((task) => ({ taskId: task.taskId, cells: task.cells.map((cell) => ({ index: cell.index, features: [...cell.features], futureProbe: [...cell.futureProbe] })) })));
  const original = originalV11();
  return {
    format: "virtual-silicon-v1.1-amendment-a-preregistration",
    milestone: "V1.1",
    amendment: "A",
    title: "Virtual Silicon V1.1 amendment A — offline policy",
    status: "PRE-REGISTERED BEFORE ANY AMENDED RUN",
    amends: { preregistrationHash: original.preregistrationHash, fixture_sha256: original.fixture_sha256, verdict: original.verdict, commit: V11_ORIGINAL_COMMIT, edited: false },
    reason: AMENDMENT_REASON,
    software_simulation_only: true,
    physical_asic: false,
    rtl_generated: false,
    level4_writes: false,
    phi: false,
    clinical_claims: false,
    new_architectural_levels: 0,
    power: "needs real board",
    acquisition_gate: "LOCKED, 0 of 5",
    scp_stub: { label: SCP_STUB_LABEL, kind: SCP_STUB_KIND, called: false, wired_to_production: false },
    candidates: CANDIDATE_ARMS.map((id) => id),
    context_arm: "flat",
    choice_granularity: "one frozen choice per workload family",
    closed_form_rule: CLOSED_FORM_RULE,
    offline_policy_rule: OFFLINE_POLICY_RULE,
    held_out_rule: HELD_OUT_RULE,
    one_time_rule: ONE_TIME_RULE,
    success_rule: SUCCESS_RULE_A,
    construction_note: CONSTRUCTION_NOTE,
    break_even_rule: BREAK_EVEN_RULE,
    experience_rule: EXPERIENCE_RULE,
    self_certify_rule: SELF_CERTIFY_RULE,
    held_out_charges: { decision: 0, consult: 0, dispatch: 0, write_back: 0 },
    one_time_ledger: { decision_per_family: DECISION_OPS, freeze_per_family: FREEZE_OPS_PER_FAMILY, write_back_per_held_out_workload: WRITE_BACK_OPS, consult_hit: CONSULT_LOOKUP_OPS + CONSULT_GATE_OPS + CONSULT_VERIFY_OPS },
    calibration_families: [...CALIBRATION_FAMILIES],
    held_out_order: HELD_OUT_A.map((item) => ({ id: item.id, family: item.family })),
    runs: RUNS,
    epochs_per_run: EPOCHS_PER_RUN,
    tasks_per_epoch: TASKS_PER_EPOCH,
    seeds: INSTANCES.map((item) => ({ instance: item.id, phase: item.phase, seeds: [...seedsForA(item.id)] })),
    fresh_seeds: [...FRESH_SEEDS_A],
    reserved_seed_rule: "Seeds 9 and 13, the 108 V1.1 seeds, and every seed recorded in any earlier capability fixture are excluded. The check script asserts disjointness.",
    economic_proxy: { label: PROXY_PRICE_LABEL, software: SOFTWARE_OP_UNIT_COST, memory: MEMORY_OP_UNIT_COST },
    results_forbidden_in_this_file: true,
    schedule: order.flatMap((id) => schedule[id]!.map((task) => ({ instance: task.instance, taskId: task.taskId, seed: task.seed, unique: task.unique, signature_sha256: sha256Text(task.signature) }))),
    schedule_sha256: sha256Text(stableJson(full)),
    replay: { command: V11A_REPLAY_COMMAND, check: V11A_CHECK_COMMAND },
  };
}

export function sealAmendmentA(): { readonly text: string; readonly hash: string; readonly fileSha256: string } {
  const source = amendmentPreregistrationBody();
  const prereg = seal(source, "preregistrationHash");
  if (/"(totalOps|opsPerVerifiedOutcome|numerator)"/.test(prereg.text)) throw new Error("amendment preregistration contains a measured result field");
  unlockDriver(prereg.hash);
  return { text: prereg.text, hash: prereg.hash, fileSha256: sha256Text(prereg.text) };
}

// ---------------------------------------------------------------------------
// Run

type Cost = { readonly totalOps: number; readonly memoryOps: number; readonly numerator: number };
const cost = (totalOps: number, memoryOps: number): Cost => ({ totalOps, memoryOps, numerator: totalOps * SOFTWARE_OP_UNIT_COST + memoryOps * MEMORY_OP_UNIT_COST });
const addCost = (...items: readonly Cost[]): Cost => cost(items.reduce((sum, item) => sum + item.totalOps, 0), items.reduce((sum, item) => sum + item.memoryOps, 0));
const armCost = (arm: ArmRecord): Cost => cost(arm.totalOps, arm.proxy.memoryOps);

function bitExact(arm: ArmRecord): boolean {
  return arm.verifiedOutcomes === arm.tasks && arm.bitExactMatches === arm.cells && arm.faceMismatches === 0 && arm.v0ProbesRejected === arm.cells
    && arm.memoryProbesRejected === arm.memoryProbesAdversarial && arm.memoryProbeCases.every((item) => item.passed) && arm.channelsSumToTotal;
}

const LABELS: Readonly<Record<string, string>> = {
  flat: "Flat 16-cell reference (context, not a candidate)",
  "flat-closed-form": "(a) Flat + V1.0 closed-form formulas",
  "hierarchical-v1.0": "(b) Hierarchical V1.0 with persistent memory",
  "hierarchical-no-memory": "(c) Hierarchical without memory",
};

function summary(arm: ArmRecord) {
  return {
    id: arm.id,
    label: LABELS[arm.id] ?? arm.id,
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
    proxyCostPerVerifiedOutcome: arm.proxy.estimatedCostPerVerifiedOutcome,
    levels: arm.levels.map((level) => ({ level: level.level, totalOps: level.totalOps })),
  };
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
    const result = store.consult(sig);
    ops += WRITE_BACK_OPS + result.ops;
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

function runAmendment(schedule: Readonly<Record<string, readonly V11ATask[]>>) {
  // Phase 1, offline: calibrate and freeze one choice per family. Nothing here is charged to a held-out workload.
  const calibration = CALIBRATION_FAMILIES.map((familyId) => {
    const arms = measureTasks(schedule[`calibration:${familyId}`]!, CANDIDATE_ARMS, RUNS, EPOCHS_PER_RUN, TASKS_PER_EPOCH);
    const eligible = CANDIDATE_ARMS.filter((id) => bitExact(arms.find((arm) => arm.id === id)!));
    if (eligible.length === 0) throw new Error(`no candidate is bit-exact on calibration for ${familyId}`);
    const numerators = CANDIDATE_ARMS.map((id) => (eligible.includes(id) ? arms.find((arm) => arm.id === id)!.proxy.numerator : Number.MAX_SAFE_INTEGER));
    const totals = CANDIDATE_ARMS.map((id) => (eligible.includes(id) ? arms.find((arm) => arm.id === id)!.totalOps : Number.MAX_SAFE_INTEGER));
    const choice: CandidateArm = CANDIDATE_ARMS[tieBreakMinimum(numerators, totals)]!;
    return { family: familyId, seeds: [...seedsForA(`calibration:${familyId}`)], arms, eligible, numerators, totals, choice, cost: addCost(...arms.map(armCost)) };
  });
  const frozen: Readonly<Record<string, CandidateArm>> = Object.freeze(Object.fromEntries(calibration.map((item) => [item.family, item.choice])));

  // Phase 2, held-out: the autonomous arm runs only the frozen choice. Zero policy operations are charged here.
  const heldOut = HELD_OUT_A.map((item) => {
    const tasks = schedule[item.id]!;
    const chosen = frozen[item.family]!;
    const fixed = measureTasks(tasks, ["flat", ...CANDIDATE_ARMS], RUNS, EPOCHS_PER_RUN, TASKS_PER_EPOCH);
    const executed = measureTasks(tasks, [chosen], RUNS, EPOCHS_PER_RUN, TASKS_PER_EPOCH)[0]!;
    const fixedChosen = fixed.find((arm) => arm.id === chosen)!;
    if (stableJson(executed) !== stableJson(fixedChosen)) throw new Error("the autonomous execution differs from the fixed arm's run of the same strategy");
    return { item, chosen, fixed, executed };
  });

  // Phase 3, offline after every held-out workload finished: write back verified experience, verify it, probe it.
  const store = new ExperienceStore();
  const calibrationByFamily = Object.fromEntries(calibration.map((item) => [item.family, item]));
  const records: ExperienceRecord[] = [];
  let writeBackOps = 0;
  for (const run of heldOut) {
    if (!bitExact(run.executed)) continue;
    const cal = calibrationByFamily[run.item.family]!;
    const record: ExperienceRecord = {
      signature: [...workloadSignature(run.item.family)],
      condition: [...EXPERIENCE_CONDITION],
      generation: EXPERIENCE_GENERATION,
      arm: run.chosen,
      basis: "calibrated",
      heldOutTotalOps: run.executed.totalOps,
      heldOutMemoryOps: run.executed.proxy.memoryOps,
      heldOutNumerator: run.executed.proxy.numerator,
      verifiedOutcomes: run.executed.verifiedOutcomes,
      tasks: run.executed.tasks,
      bitExactCells: run.executed.bitExactMatches,
      cells: run.executed.cells,
      probesRejected: run.executed.memoryProbesRejected,
      probesAdversarial: run.executed.memoryProbesAdversarial,
      calibrationNumerators: cal.numerators,
      calibrationTotalOps: cal.totals,
    };
    records.push(record);
    writeBackOps += store.writeBack(record);
  }
  const verifications = CALIBRATION_FAMILIES.map((familyId) => {
    const result = store.consult(workloadSignature(familyId));
    return { family: familyId, accepted: result.record !== null, arm: result.record?.arm ?? null, reasons: [...result.reasons], ops: result.ops };
  });
  const verifyOps = verifications.reduce((sum, item) => sum + item.ops, 0);
  const probes = runExperienceProbes(records[0]!);

  const decisionOps = DECISION_OPS * CALIBRATION_FAMILIES.length;
  const freezeOps = FREEZE_OPS_PER_FAMILY * CALIBRATION_FAMILIES.length;
  const calibrationCost = addCost(...calibration.map((item) => item.cost));
  const oneTime = {
    calibration: calibrationCost,
    decision: cost(decisionOps, 0),
    freeze: cost(freezeOps, freezeOps),
    writeBack: cost(writeBackOps, writeBackOps),
    verification: cost(verifyOps, verifyOps),
    probeHarness: cost(probes.ops, probes.ops),
  };
  const oneTimeTotal = addCost(...Object.values(oneTime));

  const probesOk = probes.rejected === probes.adversarial && probes.cases.every((item) => item.passed) && verifications.every((item) => item.accepted);
  const per = (numerator: number, verified: number) => (verified > 0 ? round12(numerator / verified) : null);
  const workloads = heldOut.map((run, index) => {
    const candidates = CANDIDATE_ARMS.map((id) => run.fixed.find((arm) => arm.id === id)!);
    const best = candidates[tieBreakMinimum(candidates.map((arm) => arm.proxy.numerator), candidates.map((arm) => arm.totalOps))]!;
    const auto = armCost(run.executed);
    const test = atMost(auto.numerator, run.executed.verifiedOutcomes, best.proxy.numerator, best.verifiedOutcomes);
    const allExact = run.fixed.every(bitExact) && bitExact(run.executed);
    const counted = run.fixed.every((arm) => arm.channelsSumToTotal && arm.levels.reduce((sum, level) => sum + level.totalOps, 0) === arm.totalOps);
    const verdict: Verdict = !test.finite ? "INSUFFICIENT_EVIDENCE" : test.passed && allExact && probesOk && counted ? "MET" : "NOT MET";
    return {
      id: run.item.id,
      family: run.item.family,
      order: index,
      seeds: [...seedsForA(run.item.id)],
      chosen: run.chosen,
      heldOutCharges: { decision: 0, consult: 0, dispatch: 0, writeBack: 0 },
      fixed: run.fixed.map(summary),
      autonomous: { ...auto, verifiedOutcomes: run.executed.verifiedOutcomes, tasks: run.executed.tasks, bitExact: bitExact(run.executed), proxyCostPerVerifiedOutcome: per(auto.numerator, run.executed.verifiedOutcomes), equalsFixedArm: run.chosen },
      best: best.id,
      choiceIsBest: best.id === run.chosen,
      test: test.test,
      passed: test.passed,
      perArm: run.fixed.map((arm) => ({ id: arm.id, numerator: arm.proxy.numerator, autonomousAtMost: atMost(auto.numerator, run.executed.verifiedOutcomes, arm.proxy.numerator, arm.verifiedOutcomes).passed })),
      gates: { allBitExact: allExact, probesRejected: probesOk, everyCostCounted: counted },
      verdict,
    };
  });

  const autoSum = workloads.reduce((sum, w) => sum + w.autonomous.numerator, 0);
  const fixedIds: ArmId[] = ["flat", ...CANDIDATE_ARMS];
  const fixedSums = Object.fromEntries(fixedIds.map((id) => [id, workloads.reduce((sum, w) => sum + w.fixed.find((arm) => arm.id === id)!.numerator, 0)]));
  const breakEven = fixedIds.map((id) => {
    const savings = workloads.map((w) => ({ id: w.id, saving: w.fixed.find((arm) => arm.id === id)!.numerator - w.autonomous.numerator }));
    const totalSaving = savings.reduce((sum, item) => sum + item.saving, 0);
    return {
      against: id,
      perWorkload: savings.map((item) => ({ id: item.id, saving: item.saving, heldOutRuns: item.saving > 0 ? Math.ceil(oneTimeTotal.numerator / item.saving) : null })),
      mixSaving: totalSaving,
      mixPasses: totalSaving > 0 ? Math.ceil(oneTimeTotal.numerator / totalSaving) : null,
    };
  });
  return {
    calibration: calibration.map((item) => ({ family: item.family, seeds: item.seeds, arms: item.arms.map(summary), eligible: item.eligible, numerators: item.numerators, choice: item.choice, cost: item.cost })),
    frozen,
    workloads,
    oneTime: { ...oneTime, total: oneTimeTotal },
    experience: { writeBackAfterHeldOut: true, records: records.length, verifications, probes, store: { ...store.counters, live: store.liveRecords() } },
    totals: { autonomousHeldOut: autoSum, autonomousWithOneTime: autoSum + oneTimeTotal.numerator, fixedHeldOut: fixedSums, verifiedOutcomes: workloads.reduce((sum, w) => sum + w.autonomous.verifiedOutcomes, 0) },
    breakEven,
  };
}

export function buildAmendmentAFixture() {
  const prereg = sealAmendmentA();
  const parity = v10ParityAgainstFixture();
  const schedule = buildAmendmentATasks();
  const first = runAmendment(schedule);
  const second = runAmendment(schedule);
  const repeatHash = sha256Text(stableJson(first));
  const repeatMatch = repeatHash === sha256Text(stableJson(second));
  const finite = first.workloads.every((w) => w.verdict !== "INSUFFICIENT_EVIDENCE");
  const verdict: Verdict = !finite ? "INSUFFICIENT_EVIDENCE" : first.workloads.every((w) => w.verdict === "MET") && parity.matches && repeatMatch ? "MET" : "NOT MET";
  const original = originalV11();
  const allFlat = first.workloads.every((w) => w.chosen === "flat-closed-form");
  const statement = [
    `Amendment A verdict ${verdict}. The original sealed V1.1 verdict stays ${original.verdict}.`,
    allFlat ? "The offline policy froze flat + V1.0 closed-form formulas for every family; the cheapest verified path did not use the hierarchy." : `Frozen choices: ${Object.entries(first.frozen).map(([id, arm]) => `${id} ${arm}`).join("; ")}.`,
    `The frozen choice equals the best fixed arm on fresh held-out seeds on ${first.workloads.filter((w) => w.choiceIsBest).length} of ${first.workloads.length} workloads.`,
    `Held-out policy charges: zero. One-time ledger: proxy numerator ${first.oneTime.total.numerator}, reported separately and not part of the per-workload test.`,
    "Proxy, not market price. No revenue and no live customer billing are claimed.",
  ].join(" ");
  const body = {
    format: "virtual-silicon-v1.1-amendment-a",
    milestone: "V1.1",
    amendment: "A",
    title: "Virtual Silicon V1.1 amendment A — offline policy",
    status: "RECORDED — SOFTWARE OFFLINE-POLICY TEST",
    amends: { preregistrationHash: original.preregistrationHash, fixture_sha256: original.fixture_sha256, verdict: original.verdict, commit: V11_ORIGINAL_COMMIT, edited: false },
    software_simulation_only: true,
    physical_chip_claim: false,
    rtl_generated: false,
    level4_writes: false,
    phi: false,
    clinical_claims: false,
    new_architectural_levels: 0,
    power: "needs real board",
    acquisition_gate: { line: "LOCKED, 0 of 5", met: 0, of: 5 },
    scp_stub: { label: SCP_STUB_LABEL, kind: SCP_STUB_KIND, called: false, ops: 0, wired_to_production: false },
    preregistrationHash: prereg.hash,
    preregistration_file_sha256: prereg.fileSha256,
    fresh_seeds: [...FRESH_SEEDS_A],
    rules: { reason: AMENDMENT_REASON, offline_policy: OFFLINE_POLICY_RULE, held_out: HELD_OUT_RULE, one_time: ONE_TIME_RULE, success: SUCCESS_RULE_A, construction: CONSTRUCTION_NOTE, break_even: BREAK_EVEN_RULE },
    repeatability: { runs: 2, match: repeatMatch, hash: repeatHash },
    v10_parity: parity,
    ...first,
    summary: { all_flat_closed_form: allFlat, statement },
    commercialization: { label: PROXY_PRICE_LABEL, customer_benefit: statement },
    frozen_files: FROZEN_FILES.map((path) => ({ path, sha256: sha256Text(readFileSync(join(repoRoot(), path), "utf8")) })),
    verdict,
    replay: { command: V11A_REPLAY_COMMAND, check: V11A_CHECK_COMMAND },
    hash_note: "fixture_sha256 is the SHA-256 of the canonical JSON body with that field removed. preregistrationHash was sealed before any amended run.",
  };
  const sealed = seal(body, "fixture_sha256");
  return { text: sealed.text, hash: sealed.hash, preregText: prereg.text, preregHash: prereg.hash };
}

// ---------------------------------------------------------------------------
// Presentational data, copied literally into the V1.1 section and the evidence entry and compared by the check

type View = {
  verdict: string; preregistrationHash: string; fixture_sha256: string; fresh_seeds: number[]; amends: { preregistrationHash: string; verdict: string };
  frozen: Record<string, string>;
  calibration: { family: string; arms: { id: string; numerator: number; bitExact: boolean }[]; choice: string; cost: Cost }[];
  workloads: { id: string; family: string; chosen: string; fixed: { id: string; numerator: number; proxyCostPerVerifiedOutcome: number | null; verifiedOutcomes: number; tasks: number }[]; autonomous: Cost & { proxyCostPerVerifiedOutcome: number | null }; best: string; choiceIsBest: boolean; test: string; passed: boolean; verdict: string }[];
  oneTime: Record<string, Cost>;
  experience: { probes: { cases: { id: string; result: string; reasons: string[] }[]; rejected: number; adversarial: number }; verifications: { family: string; accepted: boolean }[] };
  totals: { autonomousHeldOut: number; autonomousWithOneTime: number; fixedHeldOut: Record<string, number>; verifiedOutcomes: number };
  breakEven: { against: string; perWorkload: { id: string; heldOutRuns: number | null }[]; mixPasses: number | null }[];
  summary: { all_flat_closed_form: boolean; statement: string };
};
const str = (value: unknown) => String(value);

export function amendmentSectionData(f: View) {
  return {
    hash: f.preregistrationHash,
    body: f.fixture_sha256,
    verdict: f.verdict,
    amends: `${f.amends.preregistrationHash} (${f.amends.verdict}, unchanged)`,
    seeds: `${f.fresh_seeds[0]} to ${f.fresh_seeds.at(-1)}, step ${SEED_STEP_A} (${f.fresh_seeds.length} seeds; 35 calibration, 54 held out)`,
    statement: f.summary.statement,
    frozen: Object.entries(f.frozen).map(([family, arm]) => `${family}: ${arm}`).join("; "),
    calibration: f.calibration.map((c) => ({ family: c.family, choice: c.choice, cost: str(c.cost.numerator), arms: c.arms.map((arm) => `${arm.id} ${arm.numerator}${arm.bitExact ? "" : " not bit-exact"}`).join("; ") })),
    workloads: f.workloads.map((w) => ({
      id: w.id,
      chosen: w.chosen,
      fixed: w.fixed.map((arm) => `${arm.id} ${arm.numerator} / ${arm.proxyCostPerVerifiedOutcome} (${arm.verifiedOutcomes}/${arm.tasks})`).join("; "),
      auto: `${w.autonomous.numerator} / ${w.autonomous.proxyCostPerVerifiedOutcome}`,
      best: w.best,
      choiceIsBest: w.choiceIsBest,
      test: `${w.test} ${w.passed ? "passed" : "failed"}`,
      verdict: w.verdict,
    })),
    oneTime: Object.entries(f.oneTime).map(([id, c]) => `${id} ${c.numerator}`).join("; "),
    oneTimeTotal: str(f.oneTime.total!.numerator),
    totals: `autonomous held-out ${f.totals.autonomousHeldOut}; with one-time ledger ${f.totals.autonomousWithOneTime}; fixed arms held-out ${Object.entries(f.totals.fixedHeldOut).map(([id, n]) => `${id} ${n}`).join(", ")} (${f.totals.verifiedOutcomes} verified outcomes)`,
    breakEven: f.breakEven.map((b) => `${b.against}: ${b.mixPasses === null ? "never" : `${b.mixPasses} passes of the six-workload mix`} (per workload ${b.perWorkload.map((item) => `${item.id} ${item.heldOutRuns === null ? "never" : item.heldOutRuns}`).join(", ")})`),
    probes: `${f.experience.probes.rejected}/${f.experience.probes.adversarial} experience probes rejected (${f.experience.probes.cases.filter((item) => item.result === "rejected").map((item) => `${item.id}: ${item.reasons.join(", ") || "none"}`).join("; ")}); control accepted; offline verification consults accepted ${f.experience.verifications.filter((item) => item.accepted).length}/${f.experience.verifications.length}`,
  };
}

export function amendmentEntryData(f: View) {
  return {
    verdict: f.verdict,
    originalVerdict: f.amends.verdict,
    oneTime: str(f.oneTime.total!.numerator),
    workloads: f.workloads.map((w) => ({ id: w.id, choice: w.chosen, proxy: str(w.autonomous.proxyCostPerVerifiedOutcome), bestFixed: str(w.fixed.find((arm) => arm.id === w.best)!.proxyCostPerVerifiedOutcome) })),
  };
}

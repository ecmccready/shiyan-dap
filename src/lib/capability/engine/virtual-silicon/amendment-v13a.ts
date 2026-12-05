/**
 * Virtual Silicon V1.3 amendment A — measured L1-vs-L2 separation.
 * The original V1.3 result (sealed preregistration a799b9e6…, fixture 87d57e0e…, commit 7975707c) stays NOT MET as
 * history: condition (b) failed on recurring-superclusters by 600 proxy units because the calibration-based composite
 * term could not separate Level 1 reuse from Level 2 reuse. This amendment declares a sharper L1-vs-L2 estimate whose
 * only new input is the per-level overhead MEASURED in the original V1.3 run (read from the hashed original fixture,
 * no free and no fitted parameter), a tolerance for separation declared in advance, and fresh seeds never used before.
 * Same cost reductions (R1, R2), same seven families and rationales, same scale, same arms, same calibration charging.
 * The preregistration is sealed before any calibration or held-out run. Imports V0 through V1.3 unchanged.
 * Software operation counts only. No new geometry, no new level. Does not write Level 4.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { seal, sha256Text, stableJson } from "../hash";
import { MEMORY_OP_UNIT_COST, PROXY_PRICE_LABEL, SOFTWARE_OP_UNIT_COST } from "./benchmark-v03";
import { SCP_STUB_KIND, SCP_STUB_LABEL } from "./skip-recovery";
import { V10_FIXTURE_PATH } from "./benchmark-v10";
import { buildVirtualSiliconV10Tasks, type CellInputV10 } from "./suite-v10";
import { assertV10SealRejectsPrivateRead, createV10Children } from "./hierarchy-v10";
import { Level0Cell } from "./tetrahedral-unit-v07";
import { assertV13ParentSeesPortsOnly } from "./hierarchy-v13";
import { measureTasks, replayV10Schedule, strictlyBetter, atMost, unlockDriver, type ArmId, type ArmRecord } from "./driver-v13";
import {
  ARMS_V13,
  ARM_LABELS,
  COST_REDUCTIONS_V13,
  COST_RULE_V13,
  FROZEN_FILE_LIST_V13,
  NOT_REDUCED_V13,
  V13_FIXTURE_PATH,
  V13_PREREG_PATH,
} from "./benchmark-v13";
import { ACTIONS_V13, CONSULT_GATE_OPS, CONSULT_READ_MEMORY_OPS, ESTIMATOR_RULE_V13, FREEZE_MEMORY_OPS, bucketsOf, estimate16, type ActionIdV13, type CalibrationEntry } from "./estimator-v13";
import {
  CALIBRATION,
  CALIBRATION_EPOCHS,
  CALIBRATION_RUNS,
  EPOCHS_PER_RUN,
  FAMILIES,
  FRESH_SEEDS_V13,
  RUNS,
  SCHEDULE_MULTIPLIER,
  SIGNATURE_RULE,
  TASKS_PER_EPOCH,
  TASKS_PER_FAMILY,
  familyFor,
  planFamily,
  signatureOf,
  type PositionInput,
  type PositionRule,
  type V13Task,
} from "./suite-v13";
import { futureProbeFor, UNIQUES_PER_SEED } from "./suite";
import { CELL_COUNT, CELLS_PER_CHILD, CHILD_COUNT } from "./cluster-v08";
import { featuresForUnit, type ResidueProfile } from "./suite-v08";

export const V13A_FIXTURE_PATH = "fixtures/capability/virtual-silicon-v1.3-amendment-a.json";
export const V13A_PREREG_PATH = "fixtures/capability/virtual-silicon-v1.3-amendment-a-prereg.json";
export const V13A_REPLAY_COMMAND = "npm run virtual-silicon:v1.3a-benchmark";
export const V13A_CHECK_COMMAND = "npm run check:virtual-silicon-v1.3a";

/** The original V1.3, recorded as history. The check verifies these files are byte-identical to this commit. */
export const V13_ORIGINAL_COMMIT = "7975707c69ed877925041cbc4e5b63b67a398520";
export const V13_ORIGINAL_PREREG_HASH = "a799b9e69ed96b18ad57bc3ddb9686804a6f0c8dfe76a3da68ab8ca099b3ed12";
export const V13_ORIGINAL_FIXTURE_SHA256 = "87d57e0e577dd56e69a4efc0f510946ed42d7313ad74d7cf6fdf9ab75c9ff2d2";
export const V13_ORIGINAL_FILES: readonly string[] = [
  V13_PREREG_PATH,
  V13_FIXTURE_PATH,
  "src/lib/capability/engine/virtual-silicon/suite-v13.ts",
  "src/lib/capability/engine/virtual-silicon/estimator-v13.ts",
  "src/lib/capability/engine/virtual-silicon/driver-v13.ts",
  "src/lib/capability/engine/virtual-silicon/hierarchy-v13.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v13.ts",
  "scripts/virtual-silicon-v1.3-benchmark.ts",
];
const FROZEN_FILES: readonly string[] = [...FROZEN_FILE_LIST_V13, ...V13_ORIGINAL_FILES];
export const FROZEN_FILE_LIST_V13A: readonly string[] = FROZEN_FILES;

export type VerdictV13A = "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";

function repoRoot(): string {
  return join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "..");
}

// ---------------------------------------------------------------------------
// Fresh seeds (same allocation rule as V1.3, new base)

export const SEED_BASE_V13A = 13851001;
export const SEED_STEP_V13A = 12;

function seedCount(spec: { readonly rule?: PositionRule }): { pool: number; fresh: number } {
  if (!spec.rule) return { pool: 1, fresh: 0 };
  const rule = spec.rule;
  const poolSize = rule.kind === "fresh" ? 0 : rule.pool;
  const needsFresh = rule.kind === "fresh" || (rule.kind === "cluster-pool" && rule.fresh.length > 0);
  const pool = rule.kind === "cell-pool" ? 1 : Math.ceil(poolSize / UNIQUES_PER_SEED);
  return { pool, fresh: needsFresh ? TASKS_PER_FAMILY / UNIQUES_PER_SEED : 0 };
}

const ALL_IDS: readonly { readonly id: string; readonly rule?: PositionRule }[] = [...CALIBRATION, ...FAMILIES];
const SEED_COUNT = ALL_IDS.reduce((sum, item) => sum + seedCount(item).pool + seedCount(item).fresh, 0);
export const FRESH_SEEDS_V13A: readonly number[] = Array.from({ length: SEED_COUNT }, (_, k) => SEED_BASE_V13A + SEED_STEP_V13A * k);
export const INSTANCE_ORDER_V13A: readonly string[] = ALL_IDS.map((item) => item.id);

export function seedsForV13A(id: string, seedList: readonly number[] = FRESH_SEEDS_V13A): { readonly pool: readonly number[]; readonly fresh: readonly number[] } {
  let offset = 0;
  for (const item of ALL_IDS) {
    const count = seedCount(item);
    if (item.id === id) {
      const seeds = seedList.slice(offset, offset + count.pool + count.fresh);
      return { pool: seeds.slice(0, count.pool), fresh: seeds.slice(count.pool) };
    }
    offset += count.pool + count.fresh;
  }
  throw new Error(`unknown V1.3a instance ${id}`);
}

export function calibrationSeedsV13A(): readonly number[] {
  return CALIBRATION.map((item) => seedsForV13A(item.id).pool[0]!);
}

export function heldOutSeedsV13A(): readonly number[] {
  return FAMILIES.flatMap((item) => [...seedsForV13A(item.id).pool, ...seedsForV13A(item.id).fresh]);
}

// ---------------------------------------------------------------------------
// Task builder (the V1.3 builder, copied with the amendment's seeds and task-id prefix)

function identity(seeds: readonly number[], member: number): { seed: number; unique: number } {
  const seed = seeds[Math.floor(member / UNIQUES_PER_SEED)];
  if (seed === undefined) throw new Error("pool member has no seed");
  return { seed, unique: member % UNIQUES_PER_SEED };
}

function buildTask(instance: string, phase: V13Task["phase"], profile: ResidueProfile, plan: readonly PositionInput[], seeds: { pool: readonly number[]; fresh: readonly number[] }, taskIndex: number, run: number, epoch: number, slot: number): V13Task {
  const cells: CellInputV10[] = [];
  const localSeen = new Set<string>();
  for (let cluster = 0; cluster < CHILD_COUNT; cluster += 1) {
    const input = plan[cluster]!;
    for (let cell = 0; cell < CELLS_PER_CHILD; cell += 1) {
      let id: { seed: number; unique: number };
      if (input.source === "pool") id = identity(seeds.pool, input.member);
      else if (input.source === "fresh") id = identity(seeds.fresh, input.member);
      else id = identity(seeds.pool, input.cellMembers[cell]!);
      const features = featuresForUnit(id.seed, id.unique, cluster, cell, profile);
      const signature = features.join(",");
      if (localSeen.has(signature)) throw new Error("a supercluster task repeats a cell signature");
      localSeen.add(signature);
      const index = cluster * CELLS_PER_CHILD + cell;
      cells.push({ cluster, cell, index, features, signature, futureProbe: futureProbeFor(taskIndex * CELL_COUNT + index) });
    }
  }
  if (cells.length !== CELL_COUNT) throw new Error("a supercluster task must hold 16 cells");
  const childSignatures = [0, 1, 2, 3].map((cluster) => cells.filter((cell) => cell.cluster === cluster).map((cell) => cell.signature).join("|"));
  return {
    instance,
    phase,
    taskId: `v13a-${instance}-r${run}-e${epoch}-k${slot}-i${taskIndex}`,
    taskIndex,
    run,
    epoch,
    slot,
    childKeys: plan.map((item) => item.key),
    signature: childSignatures.join("/"),
    childSignatures,
    cells,
  };
}

/** Builds every instance on the given seed list (the amendment's fresh seeds unless a pre-seal smoke test passes existing ones). */
export function buildAmendmentV13ATasks(seedList: readonly number[] = FRESH_SEEDS_V13A): Readonly<Record<string, readonly V13Task[]>> {
  if (seedList.length !== SEED_COUNT) throw new Error("seed list has the wrong length");
  if (new Set(seedList).size !== seedList.length) throw new Error("fresh seeds are not unique");
  if (seedList.some((seed) => seed === 9 || seed === 13)) throw new Error("a reserved seed was scheduled");
  if (seedList === FRESH_SEEDS_V13A && FRESH_SEEDS_V13A.some((seed) => FRESH_SEEDS_V13.includes(seed))) throw new Error("an amendment seed was used by V1.3");
  const calibration = new Set(CALIBRATION.map((item) => seedsForV13A(item.id, seedList).pool[0]!));
  if (FAMILIES.some((item) => [...seedsForV13A(item.id, seedList).pool, ...seedsForV13A(item.id, seedList).fresh].some((seed) => calibration.has(seed)))) throw new Error("a calibration seed is also a held-out seed");
  const out: Record<string, V13Task[]> = {};
  for (const item of CALIBRATION) {
    const seeds = seedsForV13A(item.id, seedList);
    const tasks: V13Task[] = [];
    for (let run = 0; run < CALIBRATION_RUNS; run += 1) {
      for (let epoch = 0; epoch < CALIBRATION_EPOCHS; epoch += 1) {
        for (let slot = 0; slot < TASKS_PER_EPOCH; slot += 1) {
          const plan = [0, 1, 2, 3].map(() => ({ key: `p${slot}`, source: "pool" as const, member: slot, cellMembers: [] }));
          tasks.push(buildTask(item.id, "calibration", item.profile, plan, seeds, tasks.length, run, epoch, slot));
        }
      }
    }
    out[item.id] = tasks;
  }
  const perRun = EPOCHS_PER_RUN * TASKS_PER_EPOCH;
  for (const item of FAMILIES) {
    const spec = familyFor(item.id);
    const seeds = seedsForV13A(item.id, seedList);
    out[item.id] = planFamily(item.id).map((plan, g) => buildTask(item.id, "held-out", spec.profile, plan, seeds, g, Math.floor(g / perRun), Math.floor((g % perRun) / TASKS_PER_EPOCH), g % TASKS_PER_EPOCH));
  }
  const ownerBySignature = new Map<string, string>();
  for (const id of INSTANCE_ORDER_V13A) {
    for (const task of out[id]!) {
      task.childSignatures.forEach((signature, cluster) => {
        const owner = `${id}:${cluster}:${task.childKeys[cluster]}`;
        const prior = ownerBySignature.get(signature);
        if (prior !== undefined && prior !== owner) throw new Error(`two different cluster inputs share a signature (${prior} vs ${owner})`);
        ownerBySignature.set(signature, owner);
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// The original V1.3 record: read once from the hashed fixture

type OriginalArm = { id: string; totalOps: number; memoryOps: number; numerator: number; levels: { level: number; totalOps: number }[] };
type OriginalFamily = { id: string; arms: OriginalArm[]; adaptive: { numerator: number }; bestFixed: string; bestFixedNumerator: number; chosen: string; estimates: { action: string; estimate: number | null; actual: number }[]; b: { execution: { passed: boolean } }; a: { witness: boolean } };
type OriginalFixture = { fixture_sha256: string; preregistrationHash: string; verdict: string; families: OriginalFamily[]; calibration: { instance: string; profile: string; entries: { action: string; numerator: number; buckets: number[] }[] }[] };

export function readOriginalV13(): { fixture: OriginalFixture; text: string; preregText: string } {
  const text = readFileSync(join(repoRoot(), V13_FIXTURE_PATH), "utf8");
  const preregText = readFileSync(join(repoRoot(), V13_PREREG_PATH), "utf8");
  const fixture = JSON.parse(text) as OriginalFixture;
  const { fixture_sha256: recorded, ...body } = fixture as unknown as Record<string, unknown> & { fixture_sha256: string };
  if (recorded !== V13_ORIGINAL_FIXTURE_SHA256 || sha256Text(stableJson(body)) !== recorded) throw new Error("the original V1.3 fixture is not the recorded one");
  const prereg = JSON.parse(preregText) as Record<string, unknown> & { preregistrationHash: string };
  const { preregistrationHash, ...preregBody } = prereg;
  if (preregistrationHash !== V13_ORIGINAL_PREREG_HASH || sha256Text(stableJson(preregBody)) !== preregistrationHash || fixture.preregistrationHash !== preregistrationHash) throw new Error("the original V1.3 preregistration is not the recorded one");
  return { fixture, text, preregText };
}

export function originalOutcomeV13() {
  const { fixture } = readOriginalV13();
  const failed = fixture.families.filter((item) => !item.a.witness && !item.b.execution.passed);
  return {
    commit: V13_ORIGINAL_COMMIT,
    preregistrationHash: V13_ORIGINAL_PREREG_HASH,
    fixtureSha256: V13_ORIGINAL_FIXTURE_SHA256,
    verdict: fixture.verdict,
    conditionBFailures: failed.map((item) => ({ family: item.id, chosen: item.chosen, adaptive: item.adaptive.numerator, bestFixed: item.bestFixed, bestFixedValue: item.bestFixedNumerator, miss: item.adaptive.numerator - item.bestFixedNumerator })),
    statement: `The original V1.3 (preregistration ${V13_ORIGINAL_PREREG_HASH}, fixture ${V13_ORIGINAL_FIXTURE_SHA256}, commit ${V13_ORIGINAL_COMMIT}) is ${fixture.verdict} and stays so as history: ${failed.map((item) => `condition (b) failed on ${item.id}, where the frozen ${item.chosen} cost ${item.adaptive.numerator} against the best fixed arm ${item.bestFixed} at ${item.bestFixedNumerator}, a miss of ${item.adaptive.numerator - item.bestFixedNumerator}`).join("; ")}.`,
  };
}

// ---------------------------------------------------------------------------
// Measured constants: the per-level Level 2 overhead, per family, from the original run

const L2_ARM: ArmId = "hierarchical-v1.3";
const L1_ARM: ArmId = "hierarchical-v1.3-l1";

export const MEASURED_CONSTANT_RULE_V13A =
  "For each family f, D_f = (levels[2].totalOps of hierarchical-v1.3 minus levels[2].totalOps of hierarchical-v1.3-l1) + 2 * (memoryOps of hierarchical-v1.3 minus memoryOps of hierarchical-v1.3-l1), read from families[f].arms in the hashed original V1.3 fixture. The derivation asserts that levels[0].totalOps and levels[1].totalOps are equal between the two arms, so the whole software-operation difference sits at Level 2 (the composite store, its lookups, gates, writes and the Level 2 work a composite hit skips); the memory term uses the arm totals because the fixture does not split memory operations by level. D_f is the measured Level 2 overhead of composites over Level 1 reuse on that family's declared schedule, in proxy units (software ops * 1 + memory ops * 2). There is no free and no fitted parameter: each D_f is one recorded difference, and it equals the recorded proxy-numerator difference of the two arms by construction (asserted). Plain disclosure: these constants come from V1.3's held-out results on V1.3's seeds. Using them is the point of the amendment; the amendment's own evidence is only the run on fresh, never-used seeds.";

export type MeasuredConstant = {
  readonly family: string;
  readonly source: string;
  readonly level2OpsWithComposites: number;
  readonly level2OpsLevel1Only: number;
  readonly memoryOpsWithComposites: number;
  readonly memoryOpsLevel1Only: number;
  readonly level0Equal: boolean;
  readonly level1Equal: boolean;
  readonly overheadD: number;
};

export function deriveMeasuredConstants(): { readonly constants: readonly MeasuredConstant[]; readonly derivation: { readonly ops: number; readonly memoryOps: number } } {
  const { fixture } = readOriginalV13();
  let ops = 0;
  let memoryOps = 0;
  const readWord = (value: number) => {
    ops += 1;
    memoryOps += 1;
    return value;
  };
  const constants = FAMILIES.map((family) => {
    const recorded = fixture.families.find((item) => item.id === family.id);
    if (!recorded) throw new Error(`the original fixture has no family ${family.id}`);
    const l2 = recorded.arms.find((arm) => arm.id === L2_ARM)!;
    const l1 = recorded.arms.find((arm) => arm.id === L1_ARM)!;
    const lv = (arm: OriginalArm, level: number) => readWord(arm.levels.find((item) => item.level === level)!.totalOps);
    const level0Equal = lv(l2, 0) === lv(l1, 0);
    const level1Equal = lv(l2, 1) === lv(l1, 1);
    ops += 2;
    if (!level0Equal || !level1Equal) throw new Error(`the L2 and L1 arms differ below Level 2 on ${family.id}`);
    const a2 = lv(l2, 2);
    const a1 = lv(l1, 2);
    const m2 = readWord(l2.memoryOps);
    const m1 = readWord(l1.memoryOps);
    const overheadD = a2 - a1 + 2 * (m2 - m1);
    ops += 4;
    if (overheadD !== l2.numerator - l1.numerator) throw new Error("the measured overhead does not equal the recorded numerator difference");
    if (l2.totalOps - l1.totalOps !== a2 - a1) throw new Error("the software-operation difference is not all at Level 2");
    ops += 1;
    memoryOps += 1;
    return {
      family: family.id,
      source: `${V13_FIXTURE_PATH} families[id=${family.id}].arms[id=${L2_ARM}] and arms[id=${L1_ARM}]: levels[2].totalOps ${a2} and ${a1}, memoryOps ${m2} and ${m1} (levels[0] and levels[1] totalOps equal)`,
      level2OpsWithComposites: a2,
      level2OpsLevel1Only: a1,
      memoryOpsWithComposites: m2,
      memoryOpsLevel1Only: m1,
      level0Equal,
      level1Equal,
      overheadD,
    };
  });
  return { constants, derivation: { ops, memoryOps } };
}

// ---------------------------------------------------------------------------
// Tolerance, from the measured error in the original run

export function deriveTolerance() {
  const { fixture } = readOriginalV13();
  const pairD = (family: string) => {
    const w = fixture.families.find((item) => item.id === family)!;
    return w.arms.find((arm) => arm.id === L2_ARM)!.numerator - w.arms.find((arm) => arm.id === L1_ARM)!.numerator;
  };
  const calD = (instance: string) => {
    const c = fixture.calibration.find((item) => item.instance === instance)!;
    return c.entries.find((item) => item.action === "L2-reuse")!.numerator - c.entries.find((item) => item.action === "L1-reuse")!.numerator;
  };
  const replication = [
    { pair: "calibrate-compact vs calibrate-spread (same declared schedule, different seeds and residue profile)", left: calD("calibrate-compact"), right: calD("calibrate-spread") },
    { pair: "local-repeat vs no-repeat (same store behaviour: every Level 1 and Level 2 proposal is a first sight; different seeds, rules and residue profile)", left: pairD("local-repeat"), right: pairD("no-repeat") },
  ].map((item) => ({ ...item, error: Math.abs(item.left - item.right) }));
  const tau = Math.max(...replication.map((item) => item.error));
  const crossSchedule = { pair: "capacity-thrash vs local-repeat (same workload signature, different schedules)", left: pairD("capacity-thrash"), right: pairD("local-repeat"), error: Math.abs(pairD("capacity-thrash") - pairD("local-repeat")) };
  const originalPairError = fixture.families.map((w) => {
    const est = (action: string) => w.estimates.find((item) => item.action === action)!.estimate!;
    const predicted = est("L2-reuse") - est("L1-reuse");
    return { family: w.id, predictedD: predicted, actualD: pairD(w.id), error: Math.abs(predicted - pairD(w.id)) };
  });
  return {
    tau,
    replication,
    crossSchedule,
    originalPairError,
    rule: `Tolerance tau = ${tau} proxy units, the largest L1-vs-L2 overhead discrepancy the original V1.3 run recorded between instances that share a declared schedule but not seeds: ${replication.map((item) => `${item.pair}: ${item.left} vs ${item.right}, discrepancy ${item.error}`).join("; ")}. The sharper estimate's only error source on fresh seeds is seed dependence of the per-family overhead D_f, and that is what these pairs measure. Not used, and stated so a reader can weigh it: ${crossSchedule.pair} differ by ${crossSchedule.error} (${crossSchedule.left} vs ${crossSchedule.right}), which is why D_f is per family rather than per signature; and the original calibration-based composite term erred by ${originalPairError.map((item) => `${item.error} on ${item.family}`).join(", ")} in the L1-vs-L2 difference, the error this amendment replaces (it is the error of the old estimator, not of the sharper one). No extra margin is added, because any margin not measured would be a free parameter.`,
  };
}

export const SEPARATION_RULE_V13A =
  "Separation, declared before any run: on each family, if the L1-vs-L2 pair decides the choice (min of the two sharper estimates is strictly below every other action's estimate) and |E*[L1-reuse] - E*[L2-reuse]| <= tau, the sharper estimate cannot separate L1 and L2 there. No selection is forced: that family is marked INSUFFICIENT_EVIDENCE for separation, its held-out run executes L1-reuse only so that every cost is still counted (the declared tie order, simplest first), its result is reported but not used as an (a) witness, and the overall verdict is INSUFFICIENT_EVIDENCE. After the run, on every family the realized overhead D_actual = numerator(hierarchical-v1.3) - numerator(hierarchical-v1.3-l1) on the fresh seeds is compared with D_f; separation is confirmed on a family where the pair decided the choice if D_actual has the sign of D_f and |D_actual - D_f| <= tau, and refuted otherwise (reported; (b) carries the cost consequence).";

export const SHARPER_ESTIMATOR_RULE_V13A =
  `Sharper estimate E*: for L0-recompute, L0-recompute-loops, L2-delegate-recompute and L1-reuse, E* is the original V1.3 estimate on the amendment's own calibration table (rule unchanged: ${ESTIMATOR_RULE_V13}). For L2-reuse, 16 E*[L2-reuse] = 16 E[L1-reuse] + 16 * D_f, replacing the calibration-based composite term with the measured Level 2 overhead D_f of the same family. The original L2-reuse estimate is still computed and reported (and charged). Extra operations per family: 1 multiply and 1 add for E*[L2-reuse], 1 subtract and 1 compare for the separation test, 1 memory read and 1 gate to consult D_f, all charged to the one-time ledger; the one-time derivation of D_f from the original fixture (reads, equality asserts, arithmetic, one write per family) is a separate ledger line.`;

export const DECISION_RULE_V13A =
  "Per family, before any held-out run: compute E* for every action, apply the separation rule, then choose the minimum E*, ties broken by the V1.3 order L0-recompute, L0-recompute-loops, L2-delegate-recompute, L1-reuse, L2-reuse. The choices are frozen and hashed before the first held-out run. Proposed, not a performance theorem.";

export const CALIBRATION_RULE_V13A =
  "Calibration charging, exactly as in V1.3: every calibration run of every action on both calibration instances, the signature planning operations, the D_f derivation, the estimator operations (original and sharper), the consult reads and gates, and the freeze writes form one one-time ledger line L. Execution view: C_adaptive = the frozen arm's held-out numerator (no held-out policy charges). Amortized view: F * C_adaptive + L against F * C_other with F = 7. (a) is judged in the amortized view, (b) in the execution view; both views are reported for both conditions.";

export const SUCCESS_RULE_V13A =
  "(a) At least one family where the frozen choice is L1-reuse or L2-reuse (or L2-delegate-recompute) and C_adaptive < C_optimized_L0 (flat-closed-form) strictly, amortized view. (b) On EVERY family (witnesses included), C_adaptive <= the best of the seven fixed arms, execution view. Plus bit-exact correctness on every arm and cell, 100% probe rejection, no private child-state reads, and every cost counted. Comparisons by integer cross-multiplication of proxy numerator and verified outcomes.";

export const VERDICT_RULE_V13A =
  "INSUFFICIENT_EVIDENCE if any integrity gate fails (bit-exactness, probes, ledger channel sums, adaptive identical to the fixed run, V1.0 parity, repeat runs identical, private-read seal, R1 + R2 decomposition, admitted actions, the original V1.3 files unchanged) or if the separation rule marked any family. Otherwise MET iff (a) and (b) hold, else NOT MET. The original V1.3 verdict stays NOT MET whatever this amendment finds. No tuning after results; a bug found after sealing becomes a separately sealed, disclosed amendment.";

export const REPLICATION_NOTE_V13A =
  "What fresh seeds can and cannot show, stated before the run: the original V1.3 run recorded identical L1-vs-L2 overheads for instances that share a schedule but not seeds (the tolerance pairs), which suggests proxy costs depend on the declared schedule, not on seed values. If that holds on fresh seeds, the held-out numbers will reproduce V1.3's per family, and the amendment's evidence is a replication that the measured separation carries to new data, not an independent discovery of a new workload. If it does not hold, the separation check and (b) will show it.";

export const SMOKE_DISCLOSURE_V13A =
  "Pre-seal smoke tests, disclosed: (1) the D_f derivation, the tolerance derivation and the sharper estimator were executed on the original V1.3 fixture (the declared source; no amendment seed involved). (2) The amendment task builder was executed on the amendment seeds only to assert structure (task counts, seed disjointness, input-signature uniqueness); no arm touched an amendment seed before sealing. (3) The full amendment run loop was executed once on the existing V1.3 seeds as a crash test, and only its four gate booleans and its count of unseparated families (0) were read; no amendment seed was used. Nothing in the rules was changed after these tests.";

// ---------------------------------------------------------------------------
// Policy

const SHARPER_EXTRA_ESTIMATOR_OPS = 4; // mul + add for E*[L2-reuse], subtract + compare for separation
const CONSTANT_CONSULT_MEMORY_OPS = 1;
const CONSTANT_CONSULT_GATE_OPS = 1;

export function chooseFrozenV13A(sig: ReturnType<typeof signatureOf>, table: readonly CalibrationEntry[], constant: MeasuredConstant, tau: number) {
  const original = ACTIONS_V13.map((item) => ({ action: item.id as ActionIdV13, level: item.level as string, arm: item.arm as ArmId, ...estimate16(item.id, sig, table) }));
  const l1 = original.find((item) => item.action === "L1-reuse")!;
  const sharper = original.map((item) => (item.action === "L2-reuse" ? { ...item, value: l1.value === null ? null : l1.value + 16 * constant.overheadD } : item));
  let compareOps = 0;
  let best: (typeof sharper)[number] | null = null;
  for (const item of sharper) {
    if (item.value === null) continue;
    compareOps += 1;
    if (best === null || item.value < best.value!) best = item;
  }
  if (best === null) throw new Error("no admitted action for this family");
  const e1 = sharper.find((item) => item.action === "L1-reuse")!.value!;
  const e2 = sharper.find((item) => item.action === "L2-reuse")!.value!;
  const otherMin = Math.min(...sharper.filter((item) => item.value !== null && item.action !== "L1-reuse" && item.action !== "L2-reuse").map((item) => item.value!));
  const pairDecides = Math.min(e1, e2) < otherMin;
  const gap16 = Math.abs(e1 - e2);
  const withinTolerance = gap16 <= 16 * tau;
  const unseparated = pairDecides && withinTolerance;
  const chosen = unseparated ? sharper.find((item) => item.action === "L1-reuse")! : best;
  const consulted = sharper.filter((item) => item.value !== null).length;
  return {
    original,
    sharper,
    chosen,
    separation: { pairDecides, gap: gap16 / 16, tau, withinTolerance, unseparated },
    charges: {
      estimatorOps: original.reduce((sum, item) => sum + item.ops, 0) + compareOps + SHARPER_EXTRA_ESTIMATOR_OPS,
      consultMemoryOps: consulted * CONSULT_READ_MEMORY_OPS + CONSTANT_CONSULT_MEMORY_OPS,
      consultGateOps: consulted * CONSULT_GATE_OPS + CONSTANT_CONSULT_GATE_OPS,
      freezeMemoryOps: FREEZE_MEMORY_OPS,
    },
  };
}

// ---------------------------------------------------------------------------
// Preregistration

export function amendmentV13APreregistrationBody() {
  const schedule = buildAmendmentV13ATasks();
  const full = INSTANCE_ORDER_V13A.flatMap((id) => schedule[id]!.map((task) => ({ taskId: task.taskId, cells: task.cells.map((cell) => ({ index: cell.index, features: [...cell.features], futureProbe: [...cell.futureProbe] })) })));
  const original = originalOutcomeV13();
  const measured = deriveMeasuredConstants();
  const tolerance = deriveTolerance();
  return {
    format: "virtual-silicon-v1.3-amendment-a-preregistration",
    milestone: "V1.3 amendment A",
    title: "Virtual Silicon V1.3 amendment A — measured L1-vs-L2 separation",
    status: "PRE-REGISTERED BEFORE ANY AMENDED CALIBRATION OR HELD-OUT RUN",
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
    original: original,
    amendment_reason: "The V1.3 policy's composite term came from a calibration instance whose four tasks repeat inside every epoch; on recurring-superclusters (period 12 tasks across epochs) it predicted Level 2 reuse cheaper than Level 1 reuse, and the run measured the opposite. This amendment replaces only that term with the per-level overhead the original run measured.",
    measured_constants: { rule: MEASURED_CONSTANT_RULE_V13A, values: measured.constants, derivation_cost: { softwareOps: measured.derivation.ops, memoryAccesses: measured.derivation.memoryOps } },
    tolerance: { tau_proxy_units: tolerance.tau, rule: tolerance.rule, replication_pairs: tolerance.replication, not_used_cross_schedule: tolerance.crossSchedule, original_estimator_pair_error: tolerance.originalPairError },
    separation_rule: SEPARATION_RULE_V13A,
    estimator_rule: SHARPER_ESTIMATOR_RULE_V13A,
    decision_rule: { rule: DECISION_RULE_V13A, label: "proposed, not a performance theorem" },
    unchanged_from_v13: "Same R1 and R2 cost reductions, same seven families with the same structural rationales, same scale (3 runs x 16 epochs x 4 tasks per family), same seven arms, same calibration schedule and charging, same signature model, same optimized L0 baseline (flat-closed-form).",
    cost_reductions: COST_REDUCTIONS_V13.map((item) => ({ ...item })),
    not_reduced: NOT_REDUCED_V13,
    cost_rule: COST_RULE_V13,
    arms: ARMS_V13.map((id) => ({ id, label: ARM_LABELS[id]! })),
    actions: ACTIONS_V13.map((item) => ({ ...item })),
    signature_rule: SIGNATURE_RULE,
    policy_charges: { consult_read_memory_ops_per_entry: CONSULT_READ_MEMORY_OPS, consult_gate_ops_per_entry: CONSULT_GATE_OPS, constant_consult_memory_ops_per_family: CONSTANT_CONSULT_MEMORY_OPS, constant_consult_gate_ops_per_family: CONSTANT_CONSULT_GATE_OPS, sharper_extra_estimator_ops_per_family: SHARPER_EXTRA_ESTIMATOR_OPS, freeze_memory_ops_per_family: FREEZE_MEMORY_OPS, held_out_policy_ops: 0 },
    calibration_rule: CALIBRATION_RULE_V13A,
    success_rule: SUCCESS_RULE_V13A,
    verdict_rule: VERDICT_RULE_V13A,
    replication_note: REPLICATION_NOTE_V13A,
    scale: { families: FAMILIES.length, tasks_per_family: TASKS_PER_FAMILY, runs: RUNS, epochs_per_run: EPOCHS_PER_RUN, tasks_per_epoch: TASKS_PER_EPOCH, held_out_tasks: FAMILIES.length * TASKS_PER_FAMILY, calibration_tasks: CALIBRATION.length * CALIBRATION_RUNS * CALIBRATION_EPOCHS * TASKS_PER_EPOCH },
    calibration: CALIBRATION.map((item) => ({ id: item.id, profile: item.profile, runs: CALIBRATION_RUNS, epochs_per_run: CALIBRATION_EPOCHS, tasks_per_epoch: TASKS_PER_EPOCH, seeds: [...seedsForV13A(item.id).pool] })),
    families: FAMILIES.map((item) => ({ id: item.id, profile: item.profile, suitability: item.suitability, rationale: item.rationale, rule: JSON.parse(JSON.stringify(item.rule)) as unknown, signature: signatureOf(item.id), seeds: { pool: [...seedsForV13A(item.id).pool], fresh: [...seedsForV13A(item.id).fresh] } })),
    schedule_multiplier: SCHEDULE_MULTIPLIER,
    pre_seal_smoke_test: SMOKE_DISCLOSURE_V13A,
    fresh_seeds: [...FRESH_SEEDS_V13A],
    seed_rule: `${FRESH_SEEDS_V13A.length} seeds, ${SEED_BASE_V13A} + ${SEED_STEP_V13A}k for k = 0..${FRESH_SEEDS_V13A.length - 1}: ${calibrationSeedsV13A().length} calibration, ${heldOutSeedsV13A().length} held out, disjoint. Never used anywhere: the V1.3 seeds, seeds 9 and 13, and every number in every earlier capability fixture (V0 through V1.3 and amendments) are excluded; the check asserts it, including calibration against held-out.`,
    economic_proxy: { label: PROXY_PRICE_LABEL, software: SOFTWARE_OP_UNIT_COST, memory: MEMORY_OP_UNIT_COST },
    results_of_this_amendment_forbidden_in_this_file: true,
    results_note: "The measured constants and the tolerance pairs above are recorded results of the ORIGINAL V1.3 run, included by design. No result of this amendment's runs is in this file.",
    schedule_sha256: sha256Text(stableJson(full)),
    replay: { command: V13A_REPLAY_COMMAND, check: V13A_CHECK_COMMAND },
  };
}

export function sealAmendmentV13A(): { readonly text: string; readonly hash: string; readonly fileSha256: string } {
  const prereg = seal(amendmentV13APreregistrationBody(), "preregistrationHash");
  if (/"(totalOps|opsPerVerifiedOutcome|numerator)"/.test(prereg.text)) throw new Error("V1.3a preregistration contains a measured result field");
  unlockDriver(prereg.hash);
  return { text: prereg.text, hash: prereg.hash, fileSha256: sha256Text(prereg.text) };
}

// ---------------------------------------------------------------------------
// Run

type Cost = { readonly totalOps: number; readonly memoryOps: number; readonly numerator: number };
const cost = (totalOps: number, memoryOps: number): Cost => ({ totalOps, memoryOps, numerator: totalOps * SOFTWARE_OP_UNIT_COST + memoryOps * MEMORY_OP_UNIT_COST });
const addCost = (...items: readonly Cost[]): Cost => cost(items.reduce((sum, item) => sum + item.totalOps, 0), items.reduce((sum, item) => sum + item.memoryOps, 0));

function bitExact(arm: ArmRecord): boolean {
  return arm.verifiedOutcomes === arm.tasks && arm.bitExactMatches === arm.cells && arm.faceMismatches === 0 && arm.v0ProbesRejected === arm.cells
    && arm.memoryProbesRejected === arm.memoryProbesAdversarial && arm.memoryProbeCases.every((item) => item.passed) && arm.channelsSumToTotal;
}

function armSummary(arm: ArmRecord) {
  return {
    id: arm.id,
    label: ARM_LABELS[arm.id]!,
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
    childComputationsAvoided: arm.childComputationsAvoided,
    compositeReuses: arm.compositeReuses,
    bitExact: bitExact(arm),
    levels: arm.levels.map((item) => ({ level: item.level, totalOps: item.totalOps, featureCrossingOps: item.featureCrossingOps, cellComputeOps: item.cellComputeOps })),
  };
}

function privateReadGate() {
  const v10 = assertV10SealRejectsPrivateRead();
  const cells = Array.from({ length: 16 }, () => new Level0Cell());
  const children = createV10Children(cells, { commitInPlace: true }, [null, null, null, null]);
  const v13 = assertV13ParentSeesPortsOnly(children);
  return { v10Attempts: v10.attempts, v13Attempts: v13.attempts, v13Refused: v13.refused, passed: v13.attempts === v13.refused && v13.attempts > 0 && v10.attempts > 0 };
}

function v10Parity() {
  const recorded = JSON.parse(readFileSync(join(repoRoot(), V10_FIXTURE_PATH), "utf8")) as { workloads: { id: string; arms: { id: string }[] }[] };
  const replay = replayV10Schedule(buildVirtualSiliconV10Tasks() as unknown as Readonly<Record<string, readonly V13Task[]>>);
  let compared = 0;
  let matched = 0;
  for (const workload of replay) {
    const recordedWorkload = recorded.workloads.find((item) => item.id === workload.id)!;
    for (const arm of workload.arms) {
      compared += 1;
      const recordedArm = recordedWorkload.arms.find((item) => item.id === arm.id);
      if (recordedArm && stableJson(arm) === stableJson(recordedArm)) matched += 1;
    }
  }
  return { matches: matched === compared && compared === 24, detail: `${matched} of ${compared} V1.0 arm records reproduced exactly by the V1.3 driver on the V1.0 schedule.` };
}

const level = (arm: ArmRecord, index: 0 | 1 | 2) => arm.levels[index]!;
const ACTION_ARMS: readonly ArmId[] = ACTIONS_V13.map((item) => item.arm);

export function runLoopV13A(schedule: Readonly<Record<string, readonly V13Task[]>>) {
  const measured = deriveMeasuredConstants();
  const tolerance = deriveTolerance();
  // 1. Calibration (one-time).
  const calibration = CALIBRATION.map((item) => ({ instance: item.id, profile: item.profile, records: measureTasks(schedule[item.id]!, ACTION_ARMS, CALIBRATION_RUNS, CALIBRATION_EPOCHS, TASKS_PER_EPOCH) }));
  const table: CalibrationEntry[] = calibration.flatMap((item) => ACTIONS_V13.map((action) => {
    const record = item.records.find((arm) => arm.id === action.arm)!;
    return { profile: item.profile, action: action.id as ActionIdV13, arm: action.arm as ArmId, buckets: bucketsOf(record), admitted: bitExact(record) };
  }));
  const calibrationRuns = addCost(...calibration.flatMap((item) => item.records.map((arm) => cost(arm.totalOps, arm.proxy.memoryOps))));
  // 2. Offline policy. No held-out run has happened yet.
  const plans = FAMILIES.map((family) => {
    const signature = signatureOf(family.id);
    const constant = measured.constants.find((item) => item.family === family.id)!;
    return { family, signature, constant, choice: chooseFrozenV13A(signature, table, constant, tolerance.tau) };
  });
  const frozen = plans.map((plan) => ({ family: plan.family.id, action: plan.choice.chosen.action, arm: plan.choice.chosen.arm, unseparated: plan.choice.separation.unseparated }));
  const frozenChoicesSha256 = sha256Text(stableJson(frozen));
  const planning = cost(plans.reduce((sum, plan) => sum + plan.signature.planningOps, 0), 0);
  const derivation = cost(measured.derivation.ops, measured.derivation.memoryOps);
  const estimator = cost(plans.reduce((sum, plan) => sum + plan.choice.charges.estimatorOps, 0), 0);
  const consult = cost(plans.reduce((sum, plan) => sum + plan.choice.charges.consultMemoryOps + plan.choice.charges.consultGateOps, 0), plans.reduce((sum, plan) => sum + plan.choice.charges.consultMemoryOps, 0));
  const freeze = cost(plans.length * FREEZE_MEMORY_OPS, plans.length * FREEZE_MEMORY_OPS);
  const ledger = { calibrationRuns, planning, derivation, estimator, consult, freeze, total: addCost(calibrationRuns, planning, derivation, estimator, consult, freeze) };
  const F = FAMILIES.length;
  const L = ledger.total.numerator;
  // 3. Held-out: every arm, then the adaptive execution of the frozen arm alone.
  const families = plans.map((plan) => {
    const tasks = schedule[plan.family.id]!;
    const arms = measureTasks(tasks, ARMS_V13, RUNS, EPOCHS_PER_RUN, TASKS_PER_EPOCH);
    const adaptiveRun = measureTasks(tasks, [plan.choice.chosen.arm], RUNS, EPOCHS_PER_RUN, TASKS_PER_EPOCH)[0]!;
    const byId = (id: ArmId) => arms.find((arm) => arm.id === id)!;
    const identical = stableJson(adaptiveRun) === stableJson(byId(plan.choice.chosen.arm));
    const l0 = byId("flat-closed-form");
    const best = arms.reduce((min, arm) => (strictlyBetter(arm.proxy.numerator, arm.verifiedOutcomes, min.proxy.numerator, min.verifiedOutcomes).passed ? arm : min), arms[0]!);
    const ad = adaptiveRun.proxy.numerator;
    const adVer = adaptiveRun.verifiedOutcomes;
    const hierarchical = plan.choice.chosen.level !== "L0";
    const aExecution = strictlyBetter(ad, adVer, l0.proxy.numerator, l0.verifiedOutcomes);
    const aAmortized = strictlyBetter(F * ad + L, F * adVer, l0.proxy.numerator, l0.verifiedOutcomes);
    const bExecution = atMost(ad, adVer, best.proxy.numerator, best.verifiedOutcomes);
    const bAmortized = atMost(F * ad + L, F * adVer, best.proxy.numerator, best.verifiedOutcomes);
    const decompose = (before: ArmRecord, after: ArmRecord) => {
      const r2 = level(before, 2).featureCrossingOps - level(after, 2).featureCrossingOps;
      const r1 = level(before, 0).cellComputeOps - level(after, 0).cellComputeOps;
      const total = before.proxy.numerator - after.proxy.numerator;
      return { r1, r2, total, accounted: r1 + r2 === total && before.childComputationsAvoided === after.childComputationsAvoided && before.compositeReuses === after.compositeReuses };
    };
    const dActual = byId(L2_ARM).proxy.numerator - byId(L1_ARM).proxy.numerator;
    const sep = plan.choice.separation;
    const confirmed = Math.sign(dActual) === Math.sign(plan.constant.overheadD) && Math.abs(dActual - plan.constant.overheadD) <= tolerance.tau;
    return {
      id: plan.family.id,
      profile: plan.family.profile,
      suitability: plan.family.suitability,
      rationale: plan.family.rationale,
      signature: plan.signature,
      measuredConstantD: plan.constant.overheadD,
      estimates: plan.choice.sharper.map((item) => {
        const originalItem = plan.choice.original.find((o) => o.action === item.action)!;
        return { action: item.action, level: item.level, arm: item.arm, estimate: item.value === null ? null : item.value / 16, originalEstimate: originalItem.value === null ? null : originalItem.value / 16, actual: byId(item.arm).proxy.numerator };
      }),
      chosen: plan.choice.chosen.action,
      chosenLevel: plan.choice.chosen.level,
      chosenArm: plan.choice.chosen.arm,
      estimatedChosen: plan.choice.chosen.value! / 16,
      actualChosen: ad,
      separation: { pairDecides: sep.pairDecides, estimatedGap: sep.gap, tau: sep.tau, withinTolerance: sep.withinTolerance, unseparated: sep.unseparated, dConstant: plan.constant.overheadD, dActual, error: Math.abs(dActual - plan.constant.overheadD), outcome: sep.unseparated ? "INSUFFICIENT_EVIDENCE" : !sep.pairDecides ? "pair not deciding" : confirmed ? "confirmed" : "refuted" },
      arms: arms.map(armSummary),
      adaptive: { arm: adaptiveRun.id, numerator: ad, verifiedOutcomes: adVer, identicalToFixedRun: identical, bitExact: bitExact(adaptiveRun), amortizedShare: `${L}/${F}` },
      optimizedL0: l0.proxy.numerator,
      bestFixed: best.id,
      bestFixedNumerator: best.proxy.numerator,
      hierarchical,
      a: { hierarchicalChoice: hierarchical, execution: aExecution, amortized: aAmortized, witness: hierarchical && !sep.unseparated && aAmortized.passed },
      b: { execution: bExecution, amortized: bAmortized },
      reductions: { memory: decompose(byId("hierarchical-v1.0"), byId("hierarchical-v1.3")), noMemory: decompose(byId("hierarchical-no-memory"), byId("hierarchical-v1.3-no-memory")) },
      allBitExact: arms.every(bitExact) && bitExact(adaptiveRun),
    };
  });
  const witnesses = families.filter((item) => item.a.witness).map((item) => item.id);
  const aExecutionWitnesses = families.filter((item) => item.hierarchical && item.a.execution.passed).map((item) => item.id);
  const bMet = families.every((item) => item.b.execution.passed);
  const bAmortizedMet = families.every((item) => item.b.amortized.passed);
  const sum = (pick: (item: (typeof families)[number]) => number) => families.reduce((total, item) => total + pick(item), 0);
  return {
    calibration: calibration.map((item) => ({
      instance: item.instance,
      profile: item.profile,
      entries: ACTIONS_V13.map((action) => {
        const record = item.records.find((arm) => arm.id === action.arm)!;
        return { action: action.id, arm: action.arm, buckets: bucketsOf(record), numerator: record.proxy.numerator, bitExact: bitExact(record), admitted: bitExact(record) };
      }),
    })),
    ledger,
    frozen,
    frozenChoicesSha256,
    families,
    witnesses,
    aExecutionWitnesses,
    bMet,
    bAmortizedMet,
    unseparated: families.filter((item) => item.separation.unseparated).map((item) => item.id),
    aggregate: {
      heldOutTasks: sum((item) => item.adaptive.verifiedOutcomes),
      adaptiveExecution: sum((item) => item.adaptive.numerator),
      adaptiveWithCalibration: sum((item) => item.adaptive.numerator) + L,
      calibrationLedger: L,
      fixed: Object.fromEntries(ARMS_V13.map((id) => [id, sum((item) => item.arms.find((arm) => arm.id === id)!.numerator)])),
    },
    gatesInput: {
      allBitExact: calibration.every((item) => item.records.every(bitExact)) && families.every((item) => item.allBitExact),
      adaptiveIdentical: families.every((item) => item.adaptive.identicalToFixedRun),
      reductionsAccounted: families.every((item) => item.reductions.memory.accounted && item.reductions.noMemory.accounted),
      everyFamilyAdmitted: families.every((item) => item.estimates.some((estimate) => estimate.estimate !== null)),
    },
  };
}

export function buildAmendmentV13AFixture() {
  const prereg = sealAmendmentV13A();
  const schedule = buildAmendmentV13ATasks();
  const parity = v10Parity();
  const privateReads = privateReadGate();
  const original = originalOutcomeV13();
  const measured = deriveMeasuredConstants();
  const tolerance = deriveTolerance();
  const first = runLoopV13A(schedule);
  const second = runLoopV13A(schedule);
  const repeatHash = sha256Text(stableJson(first));
  const repeatMatch = repeatHash === sha256Text(stableJson(second));
  const originalUnchanged = (() => {
    try {
      readOriginalV13();
      return true;
    } catch {
      return false;
    }
  })();
  const gates = {
    bitExactEveryArm: first.gatesInput.allBitExact,
    probesRejected100: first.gatesInput.allBitExact,
    adaptiveIdenticalToFixedRun: first.gatesInput.adaptiveIdentical,
    reductionsAccounted: first.gatesInput.reductionsAccounted,
    everyFamilyAdmitted: first.gatesInput.everyFamilyAdmitted,
    v10Parity: parity.matches,
    repeatRunsIdentical: repeatMatch,
    noPrivateChildReads: privateReads.passed,
    calibrationCounted: first.ledger.total.numerator > 0,
    originalV13Unchanged: originalUnchanged,
  };
  const integrity = Object.values(gates).every(Boolean);
  const aMet = first.witnesses.length > 0;
  const verdict: VerdictV13A = !integrity || first.unseparated.length > 0 ? "INSUFFICIENT_EVIDENCE" : aMet && first.bMet ? "MET" : "NOT MET";
  const rs = first.families.find((item) => item.id === "recurring-superclusters")!;
  const aText = aMet
    ? `Requirement (a) met on ${first.witnesses.join(", ")} (amortized view, strict).`
    : "Requirement (a) not met: no hierarchical frozen choice beat the optimized L0 baseline after its share of the calibration ledger.";
  const bText = first.bMet ? "Condition (b) held on every family (execution view)." : `Condition (b) failed on ${first.families.filter((item) => !item.b.execution.passed).map((item) => item.id).join(", ")}.`;
  const sepText = first.unseparated.length
    ? `The sharper estimate could not separate L1 and L2 within tau = ${tolerance.tau} on ${first.unseparated.join(", ")}; no selection was forced.`
    : `On recurring-superclusters the sharper estimate separated L1 from L2 by ${rs.separation.estimatedGap} (tau ${tolerance.tau}) and froze ${rs.chosen}; the fresh-seed overhead D_actual was ${rs.separation.dActual} against the measured ${rs.separation.dConstant} (separation ${rs.separation.outcome}).`;
  const body = {
    format: "virtual-silicon-v1.3-amendment-a",
    milestone: "V1.3 amendment A",
    title: "Virtual Silicon V1.3 amendment A — measured L1-vs-L2 separation",
    status: verdict,
    software_simulation_only: true,
    physical_chip_claim: false,
    rtl_generated: false,
    level4_writes: false,
    phi: false,
    clinical_claims: false,
    new_architectural_levels: 0,
    new_geometry: false,
    power: "needs real board",
    acquisition_gate: "LOCKED, 0 of 5",
    scp_stub: { label: SCP_STUB_LABEL, kind: SCP_STUB_KIND, called: false, wired_to_production: false },
    economic_proxy: { label: PROXY_PRICE_LABEL, software: SOFTWARE_OP_UNIT_COST, memory: MEMORY_OP_UNIT_COST },
    preregistrationHash: prereg.hash,
    preregistration_file_sha256: prereg.fileSha256,
    replay: { command: V13A_REPLAY_COMMAND, check: V13A_CHECK_COMMAND },
    original,
    originalVerdict: original.verdict,
    fresh_seeds: [...FRESH_SEEDS_V13A],
    calibration_seeds: [...calibrationSeedsV13A()],
    held_out_seeds: [...heldOutSeedsV13A()],
    scale: { families: FAMILIES.length, tasksPerFamily: TASKS_PER_FAMILY, heldOutTasks: FAMILIES.length * TASKS_PER_FAMILY, calibrationTasks: CALIBRATION.length * CALIBRATION_RUNS * CALIBRATION_EPOCHS * TASKS_PER_EPOCH },
    measuredConstants: measured.constants,
    tolerance: { tau: tolerance.tau, rule: tolerance.rule, replication: tolerance.replication, crossSchedule: tolerance.crossSchedule, originalPairError: tolerance.originalPairError },
    rules: { estimator: SHARPER_ESTIMATOR_RULE_V13A, separation: SEPARATION_RULE_V13A, decision: DECISION_RULE_V13A, calibration: CALIBRATION_RULE_V13A, success: SUCCESS_RULE_V13A, verdict: VERDICT_RULE_V13A, constants: MEASURED_CONSTANT_RULE_V13A, replication: REPLICATION_NOTE_V13A },
    calibration: first.calibration,
    calibrationLedger: first.ledger,
    calibrationLedgerLine: `Calibration and planning ledger (one-time): ${first.ledger.total.numerator} proxy numerator = calibration runs ${first.ledger.calibrationRuns.numerator} + signature planning ${first.ledger.planning.numerator} + D_f derivation ${first.ledger.derivation.numerator} + estimator ${first.ledger.estimator.numerator} + consult ${first.ledger.consult.numerator} + freeze ${first.ledger.freeze.numerator}; amortized evenly as ${first.ledger.total.numerator}/${FAMILIES.length} per held-out family.`,
    frozenChoices: first.frozen,
    frozenChoicesSha256: first.frozenChoicesSha256,
    families: first.families,
    separation: { unseparated: first.unseparated, recurringSuperclusters: rs.separation },
    requirementA: { met: aMet, witnesses: first.witnesses, executionViewWitnesses: first.aExecutionWitnesses },
    conditionB: { met: first.bMet, amortizedViewMet: first.bAmortizedMet },
    aggregate: first.aggregate,
    gates,
    privateReads,
    v10_parity: parity,
    repeatability: { match: repeatMatch, sha256: repeatHash },
    frozen_files: FROZEN_FILES.map((path) => ({ path, sha256: sha256Text(readFileSync(join(repoRoot(), path), "utf8")) })),
    summary: { statement: `${aText} ${bText} ${sepText} Verdict: ${verdict}. The original V1.3 stays ${original.verdict}.` },
    verdict,
    hash_note: "fixture_sha256 is the SHA-256 of the canonical JSON body with that field removed. preregistrationHash was sealed before any amended calibration or held-out run.",
  };
  const sealed = seal(body, "fixture_sha256");
  return { text: sealed.text, hash: sealed.hash, preregText: prereg.text, preregHash: prereg.hash };
}

// ---------------------------------------------------------------------------
// Presentational data, copied literally into the V1.3 section and the evidence entry and compared by the check

type ViewV13A = {
  preregistrationHash: string; fixture_sha256: string; verdict: string; originalVerdict: string; fresh_seeds: number[]; calibration_seeds: number[]; held_out_seeds: number[];
  original: { statement: string };
  measuredConstants: { family: string; overheadD: number; source: string }[];
  tolerance: { tau: number; rule: string };
  calibrationLedgerLine: string; calibrationLedger: { total: { numerator: number } }; summary: { statement: string };
  requirementA: { met: boolean; witnesses: string[]; executionViewWitnesses: string[] }; conditionB: { met: boolean; amortizedViewMet: boolean };
  aggregate: { heldOutTasks: number; adaptiveExecution: number; adaptiveWithCalibration: number; fixed: Record<string, number> };
  gates: Record<string, boolean>;
  separation: { recurringSuperclusters: { estimatedGap: number; tau: number; dConstant: number; dActual: number; outcome: string } };
  families: {
    id: string; suitability: string; chosen: string; chosenLevel: string; chosenArm: string; estimatedChosen: number; actualChosen: number; optimizedL0: number; bestFixed: string; bestFixedNumerator: number;
    estimates: { action: string; estimate: number | null; originalEstimate: number | null; actual: number }[]; arms: { id: string; numerator: number }[];
    separation: { estimatedGap: number; dConstant: number; dActual: number; outcome: string };
    a: { witness: boolean; execution: { passed: boolean }; amortized: { passed: boolean } }; b: { execution: { passed: boolean }; amortized: { passed: boolean } };
  }[];
};

export function amendmentV13ASectionData(f: ViewV13A) {
  const F = f.families.length;
  const L = f.calibrationLedger.total.numerator;
  const rs = f.separation.recurringSuperclusters;
  return {
    hash: f.preregistrationHash,
    body: f.fixture_sha256,
    verdict: f.verdict,
    originalVerdict: f.originalVerdict,
    original: f.original.statement,
    seeds: `${f.fresh_seeds[0]} to ${f.fresh_seeds.at(-1)}, step ${SEED_STEP_V13A} (${f.fresh_seeds.length} seeds; ${f.calibration_seeds.length} calibration, ${f.held_out_seeds.length} held out, disjoint, never used before)`,
    statement: f.summary.statement,
    ledger: f.calibrationLedgerLine,
    constants: `Measured constants D_f (Level 2 overhead of composites over Level 1 reuse, from the original V1.3 fixture): ${f.measuredConstants.map((item) => `${item.family} ${item.overheadD}`).join("; ")}. These come from V1.3's held-out results; the amendment's own evidence is the fresh-seed run.`,
    tolerance: `Tolerance tau = ${f.tolerance.tau}. ${f.tolerance.rule}`,
    separation: `recurring-superclusters: estimated L1-vs-L2 gap ${rs.estimatedGap} against tau ${rs.tau}; measured D_f ${rs.dConstant}, fresh-seed D_actual ${rs.dActual}; separation ${rs.outcome}.`,
    families: f.families.map((w) => ({
      id: w.id,
      suitability: w.suitability,
      chosen: `${w.chosen} at ${w.chosenLevel} (${w.chosenArm})`,
      estimated: String(w.estimatedChosen),
      actual: String(w.actualChosen),
      optimizedL0: String(w.optimizedL0),
      amortized: `${F} x ${w.actualChosen} + ${L} = ${F * w.actualChosen + L} vs ${F} x ${w.optimizedL0} = ${F * w.optimizedL0}`,
      best: `${w.bestFixed} ${w.bestFixedNumerator}`,
      a: w.a.witness ? "witness" : `${w.chosenLevel === "L0" ? "L0 choice" : "hierarchical choice"}; execution ${w.a.execution.passed ? "beats" : "does not beat"} L0; amortized ${w.a.amortized.passed ? "beats" : "does not beat"} L0`,
      b: `execution ${w.b.execution.passed ? "held" : "failed"}; amortized ${w.b.amortized.passed ? "held" : "failed"}`,
      separation: `D_f ${w.separation.dConstant}, D_actual ${w.separation.dActual}, gap ${w.separation.estimatedGap}, ${w.separation.outcome}`,
      arms: w.arms.map((arm) => `${arm.id} ${arm.numerator}`).join("; "),
      estimates: w.estimates.map((e) => `${e.action} ${e.estimate} (V1.3 rule ${e.originalEstimate}) / ${e.actual}`).join("; "),
    })),
    requirementA: f.requirementA.met ? `MET on ${f.requirementA.witnesses.join(", ")} (amortized view); execution view: ${f.requirementA.executionViewWitnesses.join(", ")}` : `NOT MET (execution view: ${f.requirementA.executionViewWitnesses.join(", ") || "none"})`,
    conditionB: `${f.conditionB.met ? "MET" : "NOT MET"} on every family (execution view); amortized view ${f.conditionB.amortizedViewMet ? "MET" : "NOT MET"}`,
    aggregate: `adaptive ${f.aggregate.adaptiveExecution} (with calibration ${f.aggregate.adaptiveWithCalibration}); ${Object.entries(f.aggregate.fixed).map(([id, value]) => `${id} ${value}`).join(", ")} (${f.aggregate.heldOutTasks} verified outcomes each)`,
    gates: Object.entries(f.gates).map(([id, ok]) => `${id} ${ok ? "pass" : "FAIL"}`).join("; "),
  };
}

export function amendmentV13AEntryData(f: ViewV13A) {
  const rs = f.separation.recurringSuperclusters;
  return {
    verdict: f.verdict,
    originalVerdict: f.originalVerdict,
    a: f.requirementA.met ? `met on ${f.requirementA.witnesses.join(", ")}` : "not met",
    b: f.conditionB.met ? "met on every family" : `failed on ${f.families.filter((w) => !w.b.execution.passed).map((w) => w.id).join(", ")}`,
    separation: `recurring-superclusters ${rs.outcome} (D_f ${rs.dConstant}, fresh-seed D_actual ${rs.dActual}, tau ${rs.tau})`,
  };
}

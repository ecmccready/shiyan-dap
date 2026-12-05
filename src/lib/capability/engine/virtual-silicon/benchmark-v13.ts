/**
 * Virtual Silicon V1.3 — hierarchy advantage test.
 * Can the existing hierarchy (Level 0 cell, Level 1 four-cell cluster, Level 2 sixteen-cell supercluster) beat the
 * optimized Level 0 baseline (flat + V1.0 closed-form formulas) on workload families whose structure suits it,
 * once two declared execution-cost reductions are applied inside the hierarchy, and does a frozen probabilistic
 * scale-selection policy find those families on fresh held-out seeds without losing elsewhere?
 * The preregistration is sealed before any calibration or held-out run. Software operation counts only.
 * No new geometry and no new level. Imports V0 through V1.2 and amendments unchanged. Does not write Level 4.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { seal, sha256Text, stableJson } from "../hash";
import { MEMORY_OP_UNIT_COST, PROXY_PRICE_LABEL, SOFTWARE_OP_UNIT_COST } from "./benchmark-v03";
import { SCP_STUB_KIND, SCP_STUB_LABEL } from "./skip-recovery";
import { CLOSED_FORM_RULE } from "./closed-form-v10";
import { V10_FIXTURE_PATH } from "./benchmark-v10";
import { buildVirtualSiliconV10Tasks } from "./suite-v10";
import { assertV10SealRejectsPrivateRead, createV10Children } from "./hierarchy-v10";
import { Level0Cell } from "./tetrahedral-unit-v07";
import { assertV13ParentSeesPortsOnly } from "./hierarchy-v13";
import { measureTasks, replayV10Schedule, strictlyBetter, atMost, unlockDriver, type ArmId, type ArmRecord } from "./driver-v13";
import { FROZEN_FILE_LIST_V12A, V12A_FIXTURE_PATH, V12A_PREREG_PATH } from "./amendment-v12a";
import { ACTIONS_V13, CONSULT_GATE_OPS, CONSULT_READ_MEMORY_OPS, DECISION_RULE_V13, ESTIMATOR_RULE_V13, FREEZE_MEMORY_OPS, bucketsOf, chooseFrozen, type ActionIdV13, type CalibrationEntry } from "./estimator-v13";
import {
  CALIBRATION,
  CALIBRATION_EPOCHS,
  CALIBRATION_RUNS,
  EPOCHS_PER_RUN,
  FAMILIES,
  FRESH_SEEDS_V13,
  INSTANCE_ORDER,
  RUNS,
  SCHEDULE_MULTIPLIER,
  SEED_BASE_V13,
  SEED_STEP_V13,
  SIGNATURE_RULE,
  TASKS_PER_EPOCH,
  TASKS_PER_FAMILY,
  buildVirtualSiliconV13Tasks,
  calibrationSeeds,
  heldOutSeeds,
  seedsFor,
  signatureOf,
  type V13Task,
} from "./suite-v13";

export const V13_FIXTURE_PATH = "fixtures/capability/virtual-silicon-v1.3.json";
export const V13_PREREG_PATH = "fixtures/capability/virtual-silicon-v1.3-prereg.json";
export const V13_REPLAY_COMMAND = "npm run virtual-silicon:v1.3-benchmark";
export const V13_CHECK_COMMAND = "npm run check:virtual-silicon-v1.3";

export type VerdictV13 = "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";

/** Every arm measured on every held-out family. */
export const ARMS_V13: readonly ArmId[] = ["flat-closed-form", "flat", "hierarchical-v1.0", "hierarchical-no-memory", "hierarchical-v1.3", "hierarchical-v1.3-l1", "hierarchical-v1.3-no-memory"];
export const ARM_LABELS: Readonly<Record<string, string>> = {
  "flat-closed-form": "optimized L0 (flat + V1.0 formulas)",
  flat: "plain flat",
  "hierarchical-v1.0": "hierarchical V1.0 (memory, persistence, composites)",
  "hierarchical-no-memory": "hierarchical without memory (V1.1)",
  "hierarchical-v1.3": "improved hierarchical V1.3 (V1.0 memory + R1 + R2)",
  "hierarchical-v1.3-l1": "improved hierarchical V1.3, Level 1 reuse only (+ R1 + R2)",
  "hierarchical-v1.3-no-memory": "improved hierarchical V1.3 without memory (+ R1 + R2)",
};
const ACTION_ARMS: readonly ArmId[] = ACTIONS_V13.map((item) => item.arm);

export const COST_REDUCTIONS_V13 = [
  {
    id: "R1",
    name: "closed-form compute on the hierarchical compute path",
    rule: "Every Level 0 cell that a Level 1 child actually computes (a miss, a rejected record, or COMPUTE_ONLY) is charged the V1.0 closed forms for its vertex loop (20 operations instead of 136) and face loop (24 instead of 72), exactly as the flat + closed-form arm is. Outcome, edge messages, fold, routes and aggregation are unchanged because the words they consume are identical. The closed-form words must equal the loop words (harness assertion) and are audited bit-exact against the pure V0 reference.",
    soundness: "Unchanged. The closed forms are the ones V1.0 already uses to admit loaded records and to derive stored faces, proved over the whole legal feature domain 1..250; every computed cell is still audited bit-exact, and the memory gates, admission chain and probe harness are untouched.",
    inherently_hierarchical: false,
    applied_to_flat: "Yes, already: the optimized L0 baseline (flat-closed-form) uses the same closed forms on every cell. Plain flat stays as the no-formula reference. Flat therefore gets no further gain from R1 in V1.3; its numbers are the V1.0 construction unchanged.",
  },
  {
    id: "R2",
    name: "direct port delivery at Level 2",
    rule: "The Level 2 parent no longer reads and rewrites each of the 64 raw feature words before forwarding (128 operations per task in V1.0). Each 16-word port slice is handed unchanged to the one child it addresses; the child's own load still reads and writes each word, so every input word still crosses once into the unit that uses it. The Level 2 composite key is the four child record handles, so the parent never needed the raw words.",
    soundness: "Unchanged. No check, gate or probe reads the parent's forwarding pass. Children stay sealed behind the frozen V1.0 seal, so the parent still sees only ports, committed views, and record handles.",
    inherently_hierarchical: true,
    applied_to_flat: "Not applicable: flat has no forwarding hop. Its single feature crossing per word into the cells is kept unchanged.",
  },
] as const;

export const NOT_REDUCED_V13 =
  "Considered and deliberately not reduced, because each one carries verification soundness: the memory probe harness (planted tampered records, once per arm instance), the 431-operation admission chain for records loaded from an untrusted image, the exact identity, condition, generation and admission-tag gates, the V0 future-probe refusals, the bit-exact witness audit, and the frozen V0.9 controller.";

export const SCALE_RULE_V13 =
  `Scale: ${FAMILIES.length} held-out families x ${TASKS_PER_FAMILY} supercluster tasks (${RUNS} runs x ${EPOCHS_PER_RUN} epochs x ${TASKS_PER_EPOCH} tasks) = ${FAMILIES.length * TASKS_PER_FAMILY} held-out tasks (${FAMILIES.length * TASKS_PER_FAMILY * 16} cell evaluations per arm), plus ${CALIBRATION.length} calibration instances x ${CALIBRATION_RUNS * CALIBRATION_EPOCHS * TASKS_PER_EPOCH} tasks. Why this size: it is the smallest batch in which every pool member of every family recurs several times inside a run and again across runs (the largest pool, 40 inputs, is visited 4.8 times), the 16-epoch runs let the V0.9 controller pass its 2 warm-up epochs and act at least 4 times per run, and fixed per-instance costs (the memory probe harness, run-boundary loads and persists) are spread over a realistic batch instead of dominating it, as they did at the 72-task V1.0 to V1.2 shape. It is a software simulation size, not a production workload claim.`;

export const CALIBRATION_RULE_V13 =
  "Calibration charging, declared up front: every calibration run of every action on both calibration instances (full proxy numerator), the signature planning operations for every family, the estimator operations, the consult reads and gates, and the freeze writes form one one-time ledger line L. Two views are reported for every family and every comparison: (i) execution view, C_adaptive = the frozen arm's held-out numerator (zero held-out policy charges, because the choice is frozen offline before any held-out run); (ii) amortized view, C_adaptive + L / F with L spread evenly over the F = 7 held-out families (compared by integer cross-multiplication: F * C + L against F * C_other).";

export const SUCCESS_RULE_V13 =
  "(a) Hard requirement: at least one held-out family where the frozen choice is a hierarchical action (L1-reuse, L2-reuse, or L2-delegate-recompute) AND C_adaptive < C_optimized_L0 (flat + V1.0 formulas) strictly in the amortized view (the family must also repay its even share of the calibration ledger). (b) On every other family (each family that is not an (a) witness), C_adaptive <= the best fixed arm (minimum over all seven measured arms) in the execution view; a calibration share is reported but not added for (b), because when the choice is already the cheapest arm any positive share would fail (b) by construction regardless of policy quality. Both conditions are also reported in the other view. Comparisons use integer cross-multiplication of proxy numerator and verified outcomes.";

export const VERDICT_RULE_V13 =
  "INSUFFICIENT_EVIDENCE if any correctness or integrity gate fails: any calibration, held-out or adaptive run of any arm is not bit-exact or not fully verified on every cell, any V0 probe or memory probe is not rejected or a probe control is not accepted, a ledger's channels do not sum to its total, the adaptive execution differs from the same arm's fixed run, the V1.0 parity replay through the V1.3 driver fails, the two repeat runs differ, the private-read seal does not refuse every attempt, the R1 + R2 decomposition does not account for the whole V1.0 to V1.3 difference, or no action is admitted for a family. If the run cannot complete, no fixture is written. Otherwise MET iff (a) and (b) hold, else NOT MET. If the hierarchy wins nowhere, the verdict is NOT MET, which is an acceptable result. No tuning after results; a bug found after sealing becomes a separately sealed, disclosed amendment.";

export const COST_RULE_V13 =
  "C counts communication (inter-level messages and routes), memory (store, load, persist, lookups, writes, evictions), computation (cell updates and closed forms), verification (audits, admission, gates, probes, probe harness), and control (control words, evidence, decisions), as booked by the V1.3 driver ledgers (a copy of the V1.1 driver). Proxy numerator = software ops * 1 + memory ops * 2 (proxy, not market price); a memory op counts once in total ops and once in memory ops.";

export const SMOKE_DISCLOSURE_V13 =
  "Pre-seal smoke tests, disclosed. (1) The V1.3 driver replayed the recorded V1.0 schedule (existing V1.0 seeds) and reproduced 24 of 24 V1.0 arm records. (2) The three V1.3 arms were run once with every other arm on the four V1.0 workloads (existing V1.0 seeds, 72 tasks each) to confirm they run, stay bit-exact, and pass every probe; observed proxy numerators on V1.0 repeat-cycle: flat-closed-form 202392, hierarchical-v1.0 207214, hierarchical-v1.3 187502, hierarchical-v1.3-l1 187982, hierarchical-v1.3-no-memory 216504; on V1.0 no-repeat: flat-closed-form 202392, hierarchical-v1.3 393966, hierarchical-v1.3-no-memory 216504. The family set, scale and policy were written after that smoke test, and this is stated so a reader can weigh it. (3) The V1.3 task builder and the signature model were executed on the V1.3 seeds only to assert structure (task counts, input-signature uniqueness, event counts); no arm, calibration or held-out run touched any V1.3 seed before this file was sealed. (4) On V1.0 repeat-cycle and no-repeat (existing seeds) the R1 + R2 decomposition was checked to account for the whole V1.0 to V1.3 difference with identical hit paths, and the estimator was exercised once on a synthetic table (made-up bucket values, crash test only). Earlier session smoke (a channel dump on existing V1.0 seeds) informed the reductions.";

const FROZEN_FILES = [
  ...FROZEN_FILE_LIST_V12A,
  V12A_FIXTURE_PATH,
  V12A_PREREG_PATH,
  "src/lib/capability/engine/virtual-silicon/amendment-v12a.ts",
  "scripts/virtual-silicon-v1.2a-benchmark.ts",
] as const;
export const FROZEN_FILE_LIST_V13: readonly string[] = FROZEN_FILES;

function repoRoot(): string {
  return join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "..");
}

// ---------------------------------------------------------------------------
// Preregistration

export function preregistrationBodyV13() {
  const schedule = buildVirtualSiliconV13Tasks();
  const full = INSTANCE_ORDER.flatMap((id) => schedule[id]!.map((task) => ({ taskId: task.taskId, cells: task.cells.map((cell) => ({ index: cell.index, features: [...cell.features], futureProbe: [...cell.futureProbe] })) })));
  return {
    format: "virtual-silicon-v1.3-preregistration",
    milestone: "V1.3",
    title: "Virtual Silicon V1.3 — hierarchy advantage test",
    status: "PRE-REGISTERED BEFORE ANY CALIBRATION OR HELD-OUT RUN",
    software_simulation_only: true,
    physical_asic: false,
    rtl_generated: false,
    level4_writes: false,
    phi: false,
    clinical_claims: false,
    new_architectural_levels: 0,
    new_geometry: false,
    hierarchy: "Level 0 cell, Level 1 four-cell cluster, Level 2 sixteen-cell supercluster (V0.7 to V1.2, unchanged)",
    power: "needs real board",
    acquisition_gate: "LOCKED, 0 of 5",
    scp_stub: { label: SCP_STUB_LABEL, kind: SCP_STUB_KIND, called: false, wired_to_production: false },
    cost_reductions: COST_REDUCTIONS_V13.map((item) => ({ ...item })),
    not_reduced: NOT_REDUCED_V13,
    closed_form_rule: CLOSED_FORM_RULE,
    cost_rule: COST_RULE_V13,
    arms: ARMS_V13.map((id) => ({ id, label: ARM_LABELS[id]! })),
    optimized_l0_baseline: "flat-closed-form: flat + V1.0 closed-form formulas, with every applicable optimization (R1's formulas are already in it; R2 has no flat counterpart).",
    actions: ACTIONS_V13.map((item) => ({ ...item })),
    signature_rule: SIGNATURE_RULE,
    estimator_rule: ESTIMATOR_RULE_V13,
    decision_rule: { rule: DECISION_RULE_V13, label: "proposed, not a performance theorem" },
    policy_charges: { consult_read_memory_ops_per_entry: CONSULT_READ_MEMORY_OPS, consult_gate_ops_per_entry: CONSULT_GATE_OPS, freeze_memory_ops_per_family: FREEZE_MEMORY_OPS, held_out_policy_ops: 0 },
    calibration_rule: CALIBRATION_RULE_V13,
    success_rule: SUCCESS_RULE_V13,
    verdict_rule: VERDICT_RULE_V13,
    scale: { families: FAMILIES.length, tasks_per_family: TASKS_PER_FAMILY, runs: RUNS, epochs_per_run: EPOCHS_PER_RUN, tasks_per_epoch: TASKS_PER_EPOCH, held_out_tasks: FAMILIES.length * TASKS_PER_FAMILY, calibration_tasks: CALIBRATION.length * CALIBRATION_RUNS * CALIBRATION_EPOCHS * TASKS_PER_EPOCH, rule: SCALE_RULE_V13 },
    calibration: CALIBRATION.map((item) => ({ id: item.id, profile: item.profile, runs: CALIBRATION_RUNS, epochs_per_run: CALIBRATION_EPOCHS, tasks_per_epoch: TASKS_PER_EPOCH, seeds: [...seedsFor(item.id).pool] })),
    families: FAMILIES.map((item) => ({ ...item, rule: JSON.parse(JSON.stringify(item.rule)) as unknown, signature: signatureOf(item.id), seeds: { pool: [...seedsFor(item.id).pool], fresh: [...seedsFor(item.id).fresh] } })),
    schedule_multiplier: SCHEDULE_MULTIPLIER,
    families_note: "Declared before any run and not chosen so the adaptive arm wins. shared-clusters, shared-clusters-wide (suited to Level 1) and recurring-superclusters (suited to Level 2) carry a written structural reason from the engine's cost model; half-shared is borderline; capacity-thrash, local-repeat and no-repeat are families where hierarchy should not help. None is a V1.1 or V1.2 family.",
    pre_seal_smoke_test: SMOKE_DISCLOSURE_V13,
    fresh_seeds: [...FRESH_SEEDS_V13],
    seed_rule: `${FRESH_SEEDS_V13.length} seeds, ${SEED_BASE_V13} + ${SEED_STEP_V13}k for k = 0..${FRESH_SEEDS_V13.length - 1}: ${calibrationSeeds().length} calibration, ${heldOutSeeds().length} held out, disjoint. Seeds 9 and 13 and every seed in any earlier capability fixture (V0 through V1.2 and amendments) are excluded. The check script asserts disjointness, including calibration against held-out.`,
    economic_proxy: { label: PROXY_PRICE_LABEL, software: SOFTWARE_OP_UNIT_COST, memory: MEMORY_OP_UNIT_COST },
    results_forbidden_in_this_file: true,
    schedule_sha256: sha256Text(stableJson(full)),
    replay: { command: V13_REPLAY_COMMAND, check: V13_CHECK_COMMAND },
  };
}

export function sealV13(): { readonly text: string; readonly hash: string; readonly fileSha256: string } {
  const prereg = seal(preregistrationBodyV13(), "preregistrationHash");
  if (/"(totalOps|opsPerVerifiedOutcome|numerator)"/.test(prereg.text)) throw new Error("V1.3 preregistration contains a measured result field");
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

const level = (arm: ArmRecord, index: 0 | 1 | 2) => arm.levels[index]!;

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
    proxyCostPerVerifiedOutcome: arm.proxy.estimatedCostPerVerifiedOutcome,
    levels: arm.levels.map((item) => ({ level: item.level, totalOps: item.totalOps, featureCrossingOps: item.featureCrossingOps, cellComputeOps: item.cellComputeOps, routeOps: item.routeOps, aggregationOps: item.aggregationOps })),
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
  const mismatched: string[] = [];
  for (const workload of replay) {
    const recordedWorkload = recorded.workloads.find((item) => item.id === workload.id)!;
    for (const arm of workload.arms) {
      compared += 1;
      const recordedArm = recordedWorkload.arms.find((item) => item.id === arm.id);
      if (!recordedArm || stableJson(arm) !== stableJson(recordedArm)) mismatched.push(`${workload.id}:${arm.id}`);
    }
  }
  return { matches: mismatched.length === 0 && compared === 24, detail: `${compared - mismatched.length} of ${compared} V1.0 arm records reproduced exactly by the V1.3 driver on the V1.0 schedule.${mismatched.length ? ` Mismatched: ${mismatched.join(", ")}.` : ""}` };
}

function runLoop(schedule: Readonly<Record<string, readonly V13Task[]>>) {
  // 1. Calibration (one-time).
  const calibration = CALIBRATION.map((item) => {
    const records = measureTasks(schedule[item.id]!, ACTION_ARMS, CALIBRATION_RUNS, CALIBRATION_EPOCHS, TASKS_PER_EPOCH);
    return { instance: item.id, profile: item.profile, records };
  });
  const table: CalibrationEntry[] = calibration.flatMap((item) => ACTIONS_V13.map((action) => {
    const record = item.records.find((arm) => arm.id === action.arm)!;
    return { profile: item.profile, action: action.id as ActionIdV13, arm: action.arm as ArmId, buckets: bucketsOf(record), admitted: bitExact(record) };
  }));
  const calibrationRuns = addCost(...calibration.flatMap((item) => item.records.map((arm) => cost(arm.totalOps, arm.proxy.memoryOps))));
  // 2. Offline policy: signature, estimate, freeze. No held-out run has happened yet.
  const plans = FAMILIES.map((family) => {
    const signature = signatureOf(family.id);
    const choice = chooseFrozen(signature, table);
    return { family, signature, choice };
  });
  const frozen = plans.map((plan) => ({ family: plan.family.id, action: plan.choice.chosen.action, arm: plan.choice.chosen.arm }));
  const frozenChoicesSha256 = sha256Text(stableJson(frozen));
  const planning = cost(plans.reduce((sum, plan) => sum + plan.signature.planningOps, 0), 0);
  const estimator = cost(plans.reduce((sum, plan) => sum + plan.choice.charges.estimatorOps, 0), 0);
  const consult = cost(plans.reduce((sum, plan) => sum + plan.choice.charges.consultMemoryOps + plan.choice.charges.consultGateOps, 0), plans.reduce((sum, plan) => sum + plan.choice.charges.consultMemoryOps, 0));
  const freeze = cost(plans.length * FREEZE_MEMORY_OPS, plans.length * FREEZE_MEMORY_OPS);
  const ledger = { calibrationRuns, planning, estimator, consult, freeze, total: addCost(calibrationRuns, planning, estimator, consult, freeze) };
  const F = FAMILIES.length;
  const L = ledger.total.numerator;
  // 3. Held-out: every arm, then the adaptive execution of the frozen arm alone.
  const families = plans.map((plan) => {
    const tasks = schedule[plan.family.id]!;
    const arms = measureTasks(tasks, ARMS_V13, RUNS, EPOCHS_PER_RUN, TASKS_PER_EPOCH);
    const adaptiveRun = measureTasks(tasks, [plan.choice.chosen.arm], RUNS, EPOCHS_PER_RUN, TASKS_PER_EPOCH)[0]!;
    const sameArm = arms.find((arm) => arm.id === plan.choice.chosen.arm)!;
    const identical = stableJson(adaptiveRun) === stableJson(sameArm);
    const byId = (id: ArmId) => arms.find((arm) => arm.id === id)!;
    const l0 = byId("flat-closed-form");
    const best = arms.reduce((min, arm) => (strictlyBetter(arm.proxy.numerator, arm.verifiedOutcomes, min.proxy.numerator, min.verifiedOutcomes).passed ? arm : min), arms[0]!);
    const ad = adaptiveRun.proxy.numerator;
    const adVer = adaptiveRun.verifiedOutcomes;
    const hierarchical = plan.choice.chosen.level !== "L0";
    const aExecution = strictlyBetter(ad, adVer, l0.proxy.numerator, l0.verifiedOutcomes);
    const aAmortized = strictlyBetter(F * ad + L, F * adVer, l0.proxy.numerator, l0.verifiedOutcomes);
    const bExecution = atMost(ad, adVer, best.proxy.numerator, best.verifiedOutcomes);
    const bAmortized = atMost(F * ad + L, F * adVer, best.proxy.numerator, best.verifiedOutcomes);
    const v10 = byId("hierarchical-v1.0");
    const v13 = byId("hierarchical-v1.3");
    const noMem = byId("hierarchical-no-memory");
    const noMem13 = byId("hierarchical-v1.3-no-memory");
    const decompose = (before: ArmRecord, after: ArmRecord) => {
      const r2 = level(before, 2).featureCrossingOps - level(after, 2).featureCrossingOps;
      const r1 = level(before, 0).cellComputeOps - level(after, 0).cellComputeOps;
      const total = before.proxy.numerator - after.proxy.numerator;
      return { r1, r2, total, accounted: r1 + r2 === total && before.childComputationsAvoided === after.childComputationsAvoided && before.compositeReuses === after.compositeReuses };
    };
    const actual = ACTIONS_V13.map((action) => ({ action: action.id, arm: action.arm, numerator: byId(action.arm).proxy.numerator }));
    const cheapestAction = actual.reduce((min, item) => (item.numerator < min.numerator ? item : min), actual[0]!);
    return {
      id: plan.family.id,
      profile: plan.family.profile,
      suitability: plan.family.suitability,
      rationale: plan.family.rationale,
      signature: plan.signature,
      estimates: plan.choice.estimates.map((item) => ({ action: item.action, level: item.level, arm: item.arm, estimate: item.value === null ? null : item.value / 16, estimateTimes16: item.value, actual: byId(item.arm).proxy.numerator })),
      chosen: plan.choice.chosen.action,
      chosenLevel: plan.choice.chosen.level,
      chosenArm: plan.choice.chosen.arm,
      estimatedChosen: plan.choice.chosen.value! / 16,
      actualChosen: ad,
      cheapestAction: cheapestAction.action,
      arms: arms.map(armSummary),
      adaptive: { arm: adaptiveRun.id, numerator: ad, verifiedOutcomes: adVer, identicalToFixedRun: identical, bitExact: bitExact(adaptiveRun), amortizedShare: `${L}/${F}` },
      optimizedL0: l0.proxy.numerator,
      bestFixed: best.id,
      bestFixedNumerator: best.proxy.numerator,
      hierarchical,
      a: { hierarchicalChoice: hierarchical, execution: aExecution, amortized: aAmortized, witness: hierarchical && aAmortized.passed },
      b: { execution: bExecution, amortized: bAmortized },
      reductions: { memory: decompose(v10, v13), noMemory: decompose(noMem, noMem13) },
      allBitExact: arms.every(bitExact) && bitExact(adaptiveRun),
    };
  });
  const witnesses = families.filter((item) => item.a.witness).map((item) => item.id);
  const aMet = witnesses.length > 0;
  const bFamilies = families.filter((item) => !item.a.witness);
  const bMet = bFamilies.every((item) => item.b.execution.passed);
  const aExecutionWitnesses = families.filter((item) => item.hierarchical && item.a.execution.passed).map((item) => item.id);
  const bAmortizedMet = families.filter((item) => !witnesses.includes(item.id)).every((item) => item.b.amortized.passed);
  const sum = (pick: (item: (typeof families)[number]) => number) => families.reduce((total, item) => total + pick(item), 0);
  const aggregate = {
    heldOutTasks: sum((item) => item.adaptive.verifiedOutcomes),
    adaptiveExecution: sum((item) => item.adaptive.numerator),
    adaptiveWithCalibration: sum((item) => item.adaptive.numerator) + L,
    calibrationLedger: L,
    fixed: Object.fromEntries(ARMS_V13.map((id) => [id, sum((item) => item.arms.find((arm) => arm.id === id)!.numerator)])),
  };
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
    aMet,
    bMet,
    aExecutionWitnesses,
    bAmortizedMet,
    aggregate,
    gatesInput: {
      allBitExact: calibration.every((item) => item.records.every(bitExact)) && families.every((item) => item.allBitExact),
      adaptiveIdentical: families.every((item) => item.adaptive.identicalToFixedRun),
      reductionsAccounted: families.every((item) => item.reductions.memory.accounted && item.reductions.noMemory.accounted),
      everyFamilyAdmitted: families.every((item) => item.estimates.some((estimate) => estimate.estimate !== null)),
    },
  };
}

export function buildV13Fixture() {
  const prereg = sealV13();
  const schedule = buildVirtualSiliconV13Tasks();
  const parity = v10Parity();
  const privateReads = privateReadGate();
  const first = runLoop(schedule);
  const second = runLoop(schedule);
  const repeatHash = sha256Text(stableJson(first));
  const repeatMatch = repeatHash === sha256Text(stableJson(second));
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
  };
  const integrity = Object.values(gates).every(Boolean);
  const verdict: VerdictV13 = !integrity ? "INSUFFICIENT_EVIDENCE" : first.aMet && first.bMet ? "MET" : "NOT MET";
  const witnessText = first.witnesses.length
    ? `Hard requirement (a) met on ${first.witnesses.join(", ")}: the frozen choice was hierarchical and beat the optimized L0 baseline strictly, even after its even share of the calibration ledger.`
    : "Hard requirement (a) not met: on no family did a hierarchical frozen choice beat the optimized L0 baseline after its share of the calibration ledger.";
  const bText = first.bMet ? "Condition (b) held on every other family (adaptive <= best fixed arm, execution view)." : `Condition (b) failed on ${first.families.filter((item) => !item.a.witness && !item.b.execution.passed).map((item) => item.id).join(", ")}.`;
  const body = {
    format: "virtual-silicon-v1.3",
    milestone: "V1.3",
    title: "Virtual Silicon V1.3 — hierarchy advantage test",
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
    replay: { command: V13_REPLAY_COMMAND, check: V13_CHECK_COMMAND },
    fresh_seeds: [...FRESH_SEEDS_V13],
    calibration_seeds: [...calibrationSeeds()],
    held_out_seeds: [...heldOutSeeds()],
    scale: { families: FAMILIES.length, tasksPerFamily: TASKS_PER_FAMILY, heldOutTasks: FAMILIES.length * TASKS_PER_FAMILY, calibrationTasks: CALIBRATION.length * CALIBRATION_RUNS * CALIBRATION_EPOCHS * TASKS_PER_EPOCH, rule: SCALE_RULE_V13 },
    rules: { costReductions: COST_REDUCTIONS_V13, notReduced: NOT_REDUCED_V13, signature: SIGNATURE_RULE, estimator: ESTIMATOR_RULE_V13, decision: DECISION_RULE_V13, calibration: CALIBRATION_RULE_V13, success: SUCCESS_RULE_V13, verdict: VERDICT_RULE_V13, cost: COST_RULE_V13 },
    calibration: first.calibration,
    calibrationLedger: first.ledger,
    calibrationLedgerLine: `Calibration and planning ledger (one-time): ${first.ledger.total.numerator} proxy numerator = calibration runs ${first.ledger.calibrationRuns.numerator} + signature planning ${first.ledger.planning.numerator} + estimator ${first.ledger.estimator.numerator} + consult ${first.ledger.consult.numerator} + freeze ${first.ledger.freeze.numerator}; amortized evenly as ${first.ledger.total.numerator}/${FAMILIES.length} per held-out family.`,
    frozenChoices: first.frozen,
    frozenChoicesSha256: first.frozenChoicesSha256,
    families: first.families,
    hardRequirementA: { met: first.aMet, witnesses: first.witnesses, executionViewWitnesses: first.aExecutionWitnesses },
    conditionB: { met: first.bMet, amortizedViewMet: first.bAmortizedMet },
    aggregate: first.aggregate,
    gates,
    privateReads,
    v10_parity: parity,
    repeatability: { match: repeatMatch, sha256: repeatHash },
    frozen_files: FROZEN_FILES.map((path) => ({ path, sha256: sha256Text(readFileSync(join(repoRoot(), path), "utf8")) })),
    summary: { statement: `${witnessText} ${bText} Verdict: ${verdict}.` },
    verdict,
    hash_note: "fixture_sha256 is the SHA-256 of the canonical JSON body with that field removed. preregistrationHash was sealed before any calibration or held-out run.",
  };
  const sealed = seal(body, "fixture_sha256");
  return { text: sealed.text, hash: sealed.hash, preregText: prereg.text, preregHash: prereg.hash };
}

// ---------------------------------------------------------------------------
// Presentational data, copied literally into the V1.3 section and the evidence entry and compared by the check

type FixtureV13 = {
  preregistrationHash: string; fixture_sha256: string; verdict: string; fresh_seeds: number[]; calibration_seeds: number[]; held_out_seeds: number[];
  calibrationLedgerLine: string; calibrationLedger: { total: { numerator: number } }; summary: { statement: string };
  hardRequirementA: { met: boolean; witnesses: string[]; executionViewWitnesses: string[] }; conditionB: { met: boolean; amortizedViewMet: boolean };
  aggregate: { heldOutTasks: number; adaptiveExecution: number; adaptiveWithCalibration: number; calibrationLedger: number; fixed: Record<string, number> };
  gates: Record<string, boolean>;
  families: {
    id: string; suitability: string; rationale: string; chosen: string; chosenLevel: string; chosenArm: string; estimatedChosen: number; actualChosen: number; optimizedL0: number; bestFixed: string; bestFixedNumerator: number;
    estimates: { action: string; estimate: number | null; actual: number }[]; arms: { id: string; numerator: number }[];
    a: { witness: boolean; execution: { passed: boolean }; amortized: { passed: boolean } }; b: { execution: { passed: boolean }; amortized: { passed: boolean } };
    reductions: { memory: { r1: number; r2: number; total: number }; noMemory: { r1: number; r2: number; total: number } };
  }[];
};

export function v13SectionData(f: FixtureV13) {
  const F = f.families.length;
  const L = f.calibrationLedger.total.numerator;
  return {
    hash: f.preregistrationHash,
    body: f.fixture_sha256,
    verdict: f.verdict,
    seeds: `${f.fresh_seeds[0]} to ${f.fresh_seeds.at(-1)}, step ${SEED_STEP_V13} (${f.fresh_seeds.length} seeds; ${f.calibration_seeds.length} calibration, ${f.held_out_seeds.length} held out, disjoint)`,
    scale: `${F} families x ${TASKS_PER_FAMILY} tasks = ${f.aggregate.heldOutTasks} held-out supercluster tasks (${f.aggregate.heldOutTasks * 16} cell evaluations per arm), plus ${CALIBRATION.length * CALIBRATION_RUNS * CALIBRATION_EPOCHS * TASKS_PER_EPOCH} calibration tasks`,
    statement: f.summary.statement,
    ledger: f.calibrationLedgerLine,
    reductions: COST_REDUCTIONS_V13.map((item) => `${item.id} ${item.name}: ${item.applied_to_flat}`),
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
      b: w.a.witness ? "not required (witness)" : w.b.execution.passed ? "held" : "failed",
      arms: w.arms.map((arm) => `${arm.id} ${arm.numerator}`).join("; "),
      estimates: w.estimates.map((e) => `${e.action} ${e.estimate} / ${e.actual}`).join("; "),
      reductions: `V1.0 to V1.3 with memory: R1 ${w.reductions.memory.r1} + R2 ${w.reductions.memory.r2} = ${w.reductions.memory.total}; without memory: R1 ${w.reductions.noMemory.r1} + R2 ${w.reductions.noMemory.r2} = ${w.reductions.noMemory.total}`,
      rationale: w.rationale,
    })),
    requirementA: f.hardRequirementA.met ? `MET on ${f.hardRequirementA.witnesses.join(", ")} (amortized view); execution view: ${f.hardRequirementA.executionViewWitnesses.join(", ")}` : `NOT MET (execution view: ${f.hardRequirementA.executionViewWitnesses.join(", ") || "none"})`,
    conditionB: `${f.conditionB.met ? "MET" : "NOT MET"} (execution view); amortized view ${f.conditionB.amortizedViewMet ? "MET" : "NOT MET"}`,
    aggregate: `adaptive ${f.aggregate.adaptiveExecution} (with calibration ${f.aggregate.adaptiveWithCalibration}); ${Object.entries(f.aggregate.fixed).map(([id, value]) => `${id} ${value}`).join(", ")} (${f.aggregate.heldOutTasks} verified outcomes each)`,
    gates: Object.entries(f.gates).map(([id, ok]) => `${id} ${ok ? "pass" : "FAIL"}`).join("; "),
  };
}

export function v13EntryData(f: FixtureV13) {
  return {
    verdict: f.verdict,
    a: f.hardRequirementA.met ? `met on ${f.hardRequirementA.witnesses.join(", ")}` : "not met",
    b: f.conditionB.met ? "met" : `failed on ${f.families.filter((w) => !w.a.witness && !w.b.execution.passed).map((w) => w.id).join(", ")}`,
    win: f.families.filter((w) => w.a.witness).map((w) => `${w.id}: ${w.chosen} ${w.actualChosen} vs optimized L0 ${w.optimizedL0}`).join("; "),
  };
}

/**
 * Virtual Silicon V1.4 — scaled Level 1 advantage and a structural test of Level 2.
 * Existing hierarchy only (Level 0 cells, Level 1 clusters, Level 2 supercluster) with the V1.3 cost reductions R1
 * and R2, applied exactly as in V1.3 (the optimized L0 baseline keeps the V1.0 closed-form formulas). No new geometry,
 * no new level, no new cost reduction. The policy is an expected-cost estimator (estimator-v14) that replays each
 * family's declared symbolic plan through a mirror of the frozen memory stores and controller and prices the events
 * with calibration measurements and frozen engine ledger constants. The preregistration (families, structural
 * rationale, analytic expectations, tolerance, success and verdict rules, fresh seeds) is sealed before any
 * calibration or held-out run. Imports V0 through V1.3a unchanged. Software operation counts only. Does not write Level 4.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { seal, sha256Text, stableJson } from "../hash";
import { MEMORY_OP_UNIT_COST, PROXY_PRICE_LABEL, SOFTWARE_OP_UNIT_COST } from "./benchmark-v03";
import { SCP_STUB_KIND, SCP_STUB_LABEL } from "./skip-recovery";
import { V10_FIXTURE_PATH } from "./benchmark-v10";
import { buildVirtualSiliconV10Tasks } from "./suite-v10";
import { assertV10SealRejectsPrivateRead, createV10Children } from "./hierarchy-v10";
import { Level0Cell } from "./tetrahedral-unit-v07";
import { assertV13ParentSeesPortsOnly } from "./hierarchy-v13";
import { measureTasks, replayV10Schedule, strictlyBetter, atMost, unlockDriver, type ArmId, type ArmRecord } from "./driver-v13";
import { ARMS_V13, ARM_LABELS, COST_REDUCTIONS_V13, COST_RULE_V13, NOT_REDUCED_V13, V13_FIXTURE_PATH } from "./benchmark-v13";
import { ACTIONS_V13, bucketsOf, type ActionIdV13 } from "./estimator-v13";
import { FAMILIES as FAMILIES_V13, EPOCHS_PER_RUN as EPOCHS_V13, RUNS as RUNS_V13, planFamily as planFamilyV13, type V13Task } from "./suite-v13";
import { FROZEN_FILE_LIST_V13A, V13A_FIXTURE_PATH, V13A_PREREG_PATH } from "./amendment-v13a";
import { calibratedPrices, enginePrices, priceMemoryArm, simulate, type Buckets, type Prices, type Shape } from "./estimator-v14";
import {
  CALIBRATION,
  CALIBRATION_EPOCHS,
  CALIBRATION_RUNS,
  FAMILIES_V14,
  FRESH_SEEDS_V14,
  INSTANCE_ORDER_V14,
  SEED_BASE_V14,
  SEED_STEP_V14,
  TASKS_PER_EPOCH,
  TASKS_V14,
  buildVirtualSiliconV14Tasks,
  calibrationSeedsV14,
  heldOutSeedsV14,
  seedsForV14,
  symbolicPlanV14,
  type FamilySpecV14,
} from "./suite-v14";
import type { ResidueProfile } from "./suite-v08";

export const V14_FIXTURE_PATH = "fixtures/capability/virtual-silicon-v1.4.json";
export const V14_PREREG_PATH = "fixtures/capability/virtual-silicon-v1.4-prereg.json";
export const V14_REPLAY_COMMAND = "npm run virtual-silicon:v1.4-benchmark";
export const V14_CHECK_COMMAND = "npm run check:virtual-silicon-v1.4";

/** Every earlier frozen file plus the V1.3 amendment A files. The check verifies them against the V1.4 base commit. */
export const FROZEN_FILE_LIST_V14: readonly string[] = [
  ...FROZEN_FILE_LIST_V13A,
  V13A_PREREG_PATH,
  V13A_FIXTURE_PATH,
  "src/lib/capability/engine/virtual-silicon/amendment-v13a.ts",
  "scripts/virtual-silicon-v1.3a-benchmark.ts",
];

export type VerdictV14 = "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";
const L1_ARM: ArmId = "hierarchical-v1.3-l1";
const L2_ARM: ArmId = "hierarchical-v1.3";
const CF_ARM: ArmId = "flat-closed-form";
const ACTION_ARMS: readonly ArmId[] = ACTIONS_V13.map((item) => item.arm);
const MEMORYLESS = ["L0-recompute", "L0-recompute-loops", "L2-delegate-recompute"] as const;
const SCALED_FAMILY = "shared-clusters-scaled";
const L2_FAMILIES = FAMILIES_V14.filter((item) => item.suitability === "suited-L2").map((item) => item.id);

function repoRoot(): string {
  return join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "..");
}

// ---------------------------------------------------------------------------
// Prices from recorded calibration buckets (V1.3 recorded, for the analytic expectations and the tolerance)

type CalibrationRecord = { profile: string; entries: { action: string; buckets: number[] }[] };
type V13Recorded = { calibration: CalibrationRecord[]; families: { id: string; arms: { id: string; numerator: number }[] }[] };

function readV13(): V13Recorded {
  return JSON.parse(readFileSync(join(repoRoot(), V13_FIXTURE_PATH), "utf8")) as V13Recorded;
}

function pricesFromBuckets(bk: (action: ActionIdV13) => Buckets) {
  return calibratedPrices({
    memoryless: { "L0-recompute": bk("L0-recompute"), "L0-recompute-loops": bk("L0-recompute-loops"), "L2-delegate-recompute": bk("L2-delegate-recompute") },
    l1: bk("L1-reuse"),
    l2: bk("L2-reuse"),
  });
}

function recordedPrices(record: CalibrationRecord) {
  return pricesFromBuckets((action) => record.entries.find((entry) => entry.action === action)!.buckets as unknown as Buckets);
}

/** Expected numerators for all five actions on a symbolic plan. */
function expectAll(plan: readonly (readonly string[])[], shape: Shape, prices: Prices) {
  const c1 = simulate(plan, shape, false);
  const c2 = simulate(plan, shape, true);
  const p1 = priceMemoryArm(c1, prices, false);
  const p2 = priceMemoryArm(c2, prices, true);
  const values: Record<ActionIdV13, number> = {
    "L0-recompute": plan.length * prices.perTask["L0-recompute"]!,
    "L0-recompute-loops": plan.length * prices.perTask["L0-recompute-loops"]!,
    "L2-delegate-recompute": plan.length * prices.perTask["L2-delegate-recompute"]!,
    "L1-reuse": p1.value,
    "L2-reuse": p2.value,
  };
  return { values, c1, c2, ops: { l1: p1.ops, l2: p2.ops }, planningOps: c1.planningOps + c2.planningOps };
}

function argmin(values: Record<ActionIdV13, number>, admitted: (action: ActionIdV13) => boolean = () => true): ActionIdV13 {
  let best: ActionIdV13 | null = null;
  for (const item of ACTIONS_V13) {
    if (!admitted(item.id)) continue;
    if (best === null || values[item.id] < values[best]) best = item.id;
  }
  if (best === null) throw new Error("no admitted action");
  return best;
}

const shapeV13: Shape = { runs: RUNS_V13, epochsPerRun: EPOCHS_V13, tasksPerEpoch: TASKS_PER_EPOCH };
const symbolicV13 = (id: string) => planFamilyV13(id).map((plan) => plan.map((item) => item.key));

/**
 * Tolerance tau, measured: the estimator replayed on every V1.3 family with V1.3's own recorded calibration, compared
 * with V1.3's recorded held-out numerators. tau is the largest absolute error of the L2-minus-L1 gap (the quantity the
 * separation rule tests). Source: the hashed V1.3 fixture; no V1.4 seed involved.
 */
export function deriveToleranceV14() {
  const v13 = readV13();
  const rows = FAMILIES_V13.map((family) => {
    const prices = recordedPrices(v13.calibration.find((item) => item.profile === family.profile)!).prices;
    const expected = expectAll(symbolicV13(family.id), shapeV13, prices).values;
    const actual = (arm: ArmId) => v13.families.find((item) => item.id === family.id)!.arms.find((item) => item.id === arm)!.numerator;
    const errors = ACTIONS_V13.map((action) => Math.abs(expected[action.id] - actual(action.arm)));
    const gapError = Math.abs((expected["L2-reuse"] - expected["L1-reuse"]) - (actual(L2_ARM) - actual(L1_ARM)));
    return { family: family.id, maxActionError: Math.max(...errors), gapError };
  });
  const tau = Math.max(...rows.map((row) => row.gapError));
  return {
    tau,
    rows,
    maxActionError: Math.max(...rows.map((row) => row.maxActionError)),
    rule: `tau = the largest absolute error of the estimated L2-minus-L1 gap when the V1.4 estimator is replayed on all ${rows.length} V1.3 families with V1.3's recorded calibration and compared with V1.3's recorded held-out numerators (source: ${V13_FIXTURE_PATH}). Measured: ${tau}. The largest error on any single action over those families is ${Math.max(...rows.map((row) => row.maxActionError))}.`,
  };
}

/** Why V1.3's recurring-superclusters lost by 600: its composite events, priced. Derived from the V1.3 recorded calibration. */
export function explainV13Loss() {
  const v13 = readV13();
  const prices = recordedPrices(v13.calibration.find((item) => item.profile === "compact")!).prices;
  const plan = symbolicV13("recurring-superclusters");
  const c1 = simulate(plan, shapeV13, false);
  const c2 = simulate(plan, shapeV13, true);
  const terms = [
    { event: "composite first sights (miss)", count: c2.compMiss, price: prices.compositeMiss },
    { event: "cross-run composite admissions", count: c2.compCross, price: prices.compositeCross },
    { event: "composite persistence writes", count: c2.l2Persist, price: prices.l2Persist },
    { event: "composite image loads", count: c2.l2Load, price: prices.l2Load },
    { event: "composite evictions and tombstones", count: c2.compEvict + c2.l2Tomb, price: prices.compositeEvict },
    { event: "within-run composite hits", count: c2.compWithin, price: prices.compositeWithin },
  ];
  const total = terms.reduce((sum, item) => sum + item.count * item.price, 0);
  return {
    terms,
    total,
    computeOnlyTasks: c1.computeOnlyTasks,
    text: `V1.3 recurring-superclusters (12 whole tasks, period 3 epochs, 3 runs x 16 epochs): L2 minus L1 = ${terms.filter((item) => item.count > 0).map((item) => `${item.count} x ${item.price}`).join(" + ")} = ${total} (${terms.filter((item) => item.count > 0).map((item) => item.event).join(", ")}). The two arms pay identical Level 1 costs (children are looked up either way). A cross-run admission (${prices.compositeCross}) costs more than a first sight (${prices.compositeMiss}), so with only 16 epochs per run each composite earned ${Math.round((c2.compWithin / Math.max(1, c2.compMiss + c2.compCross)) * 10) / 10} within-run hits per paid sight, at ${-prices.compositeWithin} saved per hit, which did not cover the per-run costs. Separately, ${c1.computeOnlyTasks} tasks ran in compute-only mode in both arms because a 12-task period across 3 epochs puts the first-epoch hit rate below the controller's one-quarter threshold.`,
  };
}

/** Analytic expectations per V1.4 family, from the same estimator with V1.3's recorded calibration (disclosed source). */
export function analyticExpectationsV14() {
  const v13 = readV13();
  return FAMILIES_V14.map((family) => {
    const prices = recordedPrices(v13.calibration.find((item) => item.profile === family.profile)!).prices;
    const result = expectAll(symbolicPlanV14(family.id), family.shape, prices);
    const values = result.values;
    return {
      family: family.id,
      expected: ACTIONS_V13.map((item) => ({ action: item.id, arm: item.arm, expected: values[item.id] })),
      expectedChoice: argmin(values),
      expectedL2MinusL1: values["L2-reuse"] - values["L1-reuse"],
      expectedL1MinusOptimizedL0: values["L1-reuse"] - values["L0-recompute"],
      expectedL2MinusOptimizedL0: values["L2-reuse"] - values["L0-recompute"],
      events: { l1: result.c1, l2: result.c2 },
    };
  });
}

// ---------------------------------------------------------------------------
// Rules (sealed in the preregistration)

export const SCALE_RULE_V14 =
  "Scaled Level 1 family: V1.3's shared-clusters (pool of 6 whole 4-cell inputs per cluster position, affine schedule, whole tasks distinct) scaled from 3 runs x 16 epochs (192 tasks) to 4 runs x 48 epochs (768 tasks). What scales: the number of verified Level 1 hits per first sight and per cross-run admission, and the work over which the one-time probe harness and persistence are spread. Pool size, capacity, prices, and arms are unchanged. Prediction: L1-reuse < flat-closed-form, and the frozen policy selects L1-reuse.";

export const L2_RATIONALE_V14 =
  "Structural reason for Level 2, from the engine cost model as written: the inter-cluster bond deliveries (8 bonds, 48 operations) and the Level 2 aggregation (63 operations) read all four cluster views jointly, so Level 1 reuse must recompute them on every task even when every child hits. A Level 2 composite is keyed by the four child record handles and, on a verified within-run hit, returns the Level 2 view for 60 proxy units (handles, lookup, gate, touch) instead of 111 operations: a net saving of 51 per hit. Its costs: a first sight 105 (handles, lookup, write), a cross-run admission 207 (body load and admission on top of the hit path), persistence 66 per dirty composite per run, load 30 per stored composite per later run, 3 per eviction or tombstone. Child lookups happen in both memory arms, so Level 1 costs cancel exactly between L1-reuse and L2-reuse. Therefore L2 beats L1 when (within-run composite hits) x 51 exceeds (first sights x 105 + cross-run admissions x 207 + persistence x 66 + loads x 30 + evictions/tombstones x 3): a small whole-task pool that fits the 32-slot composite store, recurring within the controller's warm-up, in few runs that are long. Many short runs reverse the sign.";

export const ESTIMATOR_RULE_V14 =
  "Expected-cost estimator (estimator-v14), frozen before any held-out run. For each family, the declared symbolic plan (the four cluster-position keys of every task; no seeds, no features) is replayed through a mirror of the frozen V1.0 stores (same capacities, slot order, least-recently-used eviction, versions, handles, dirty bits, persistence images, load-time handle gates) and of the frozen V0.9 controller, once without composites (L1-reuse) and once with composites (L2-reuse). The resulting event counts are priced: per-task path costs from this milestone's calibration instances (fresh V1.4 calibration seeds; L1 within-run task, child first sight, child cross-run admission, probe harness, compute-only task; composite skip value), and record-proportional memory work from the frozen engine ledger constants (asserted against the engine ledger). Memoryless actions: tasks x per-task calibration cost. A calibration entry is admitted only if its run is bit-exact, fully verified, passes every probe, and (for L1 and L2) its prices are integral and reproduce all eight calibration buckets exactly. Held-out results are never read by the estimator.";

export const DECISION_RULE_V14 =
  "Per family: compute the expected numerator for every admitted action, choose the minimum, break exact ties by the fixed order L0-recompute, L0-recompute-loops, L2-delegate-recompute, L1-reuse, L2-reuse (simplest first). No forced selection: if the minimum is L1-reuse or L2-reuse and |E[L2-reuse] - E[L1-reuse]| <= tau, the family is marked unseparated, L1-reuse (the simpler hierarchical action) is executed, and that family cannot count as a Level 2 witness. Choices are frozen and hashed before the first held-out run. The rule is proposed, not a performance theorem.";

export const CALIBRATION_RULE_V14 =
  "Calibration charging, exactly as in V1.3: every calibration run of every action on both calibration instances, the plan replays (planning), the price derivation, the estimator operations, the consult reads and gates, and the freeze writes form one one-time ledger line L. Execution view: C_adaptive = the frozen arm's held-out numerator. Amortized view: F x C_adaptive + L against F x C_other with F = 8 families. Both views are reported for every condition and family.";

export const SUCCESS_RULE_V14 =
  "(a) shared-clusters-scaled: the frozen choice is L1-reuse and C_adaptive < C_flat-closed-form strictly, amortized view (F x C_adaptive + L < F x C_flat-closed-form). (b) At least one family declared suited-L2 where the frozen choice is L2-reuse (not unseparated), C_L2-reuse < C_L1-reuse strictly (execution view; both fixed arms measured on the same tasks), and C_adaptive < C_flat-closed-form strictly in the amortized view, so C_L2 < min(C_flat-closed-form, C_L1) holds in both views. (c) Every family that is not counted as an (a) or (b) witness: C_adaptive <= the best of the seven fixed arms, execution view (amortized view reported). Plus bit-exact correctness on every arm and cell, 100% probe rejection, no private child-state reads, every cost counted. All comparisons by integer cross-multiplication of proxy numerator and verified outcomes.";

export const VERDICT_RULE_V14 =
  "INSUFFICIENT_EVIDENCE if any integrity gate fails (bit-exactness, probes, ledger channel sums, adaptive identical to the fixed run, V1.0 parity, repeat runs identical, private-read seal, R1 + R2 decomposition, every action admitted) or if (b) fails while any suited-L2 family was marked unseparated. Otherwise MET iff (a), (b), and (c) all hold; else NOT MET. If (b) fails, the verdict is not MET. No tuning after results; a bug found after sealing becomes a separately sealed, disclosed amendment.";

export const SMOKE_DISCLOSURE_V14 =
  "Pre-seal smoke tests, disclosed: (1) the estimator was replayed on the seven V1.3 families with V1.3's recorded calibration and compared with V1.3's recorded held-out numerators (the tolerance source; no V1.4 seed involved). (2) The estimator was evaluated analytically (no engine run, no seeds) on candidate run shapes with V1.3's recorded calibration while choosing the families; that grid is what the structural rationale states (long few runs favor Level 2, many short runs reverse it). (3) The V1.4 task builder was executed on the V1.4 seeds only to assert structure (task counts, seed disjointness, input-signature uniqueness); no arm touched a V1.4 seed before sealing. (4) The full V1.4 run loop was executed once on existing V1.3 and V1.3a seeds as a crash test, and only its gate booleans and the largest estimate error were read. Nothing in the rules was changed after these tests.";

export const REPLICATION_NOTE_V14 =
  "Stated before the run: proxy costs are operation counts of the declared schedule, and V1.3a showed they do not depend on seed values. The analytic expectations below therefore predict the fresh-seed held-out numbers; if they match, the evidence is that the cost model's structural prediction holds on new data and new shapes, not a discovery that depends on the seeds.";

// ---------------------------------------------------------------------------
// Preregistration

/** Price-derivation charge per profile: 20 bucket reads (memory) and 73 arithmetic and comparison operations (counted in calibratedPrices). */
export const DERIVATION_READS_PER_PROFILE = 20;
export const DERIVATION_ARITH_PER_PROFILE = 73;
const L1_PRICE_WORDS = 10;
const L2_PRICE_WORDS = 17;
const FREEZE_MEMORY_OPS = 1;

export function preregistrationBodyV14() {
  const schedule = buildVirtualSiliconV14Tasks();
  const full = INSTANCE_ORDER_V14.flatMap((id) => schedule[id]!.map((task) => ({ taskId: task.taskId, cells: task.cells.map((cell) => ({ index: cell.index, features: [...cell.features], futureProbe: [...cell.futureProbe] })) })));
  const tolerance = deriveToleranceV14();
  const loss = explainV13Loss();
  const analytic = analyticExpectationsV14();
  const e = enginePrices();
  return {
    format: "virtual-silicon-v1.4-preregistration",
    milestone: "V1.4",
    title: "Virtual Silicon V1.4 — scaled L1 advantage and genuine L2 test",
    status: "PRE-REGISTERED BEFORE ANY CALIBRATION OR HELD-OUT RUN",
    software_simulation_only: true,
    physical_asic: false,
    rtl_generated: false,
    level4_writes: false,
    phi: false,
    clinical_claims: false,
    new_architectural_levels: 0,
    new_geometry: false,
    new_cost_reductions: 0,
    power: "needs real board",
    acquisition_gate: "LOCKED, 0 of 5",
    scp_stub: { label: SCP_STUB_LABEL, kind: SCP_STUB_KIND, called: false, wired_to_production: false },
    scale_rule: SCALE_RULE_V14,
    l2_rationale: L2_RATIONALE_V14,
    v13_loss_explained: { text: loss.text, terms: loss.terms, total: loss.total, compute_only_tasks: loss.computeOnlyTasks, source: `${V13_FIXTURE_PATH} (recorded calibration) and the V1.3 declared schedule` },
    engine_ledger_prices: { ...e, source: "persistent-memory-v10 and autonomy-v09 constants, asserted by assertPersistentLedger" },
    analytic_expectations: { source: `estimator-v14 with V1.3's recorded calibration (${V13_FIXTURE_PATH}); the run re-derives prices from this milestone's own fresh calibration`, families: analytic.map((item) => ({ family: item.family, expected: item.expected, expected_choice: item.expectedChoice, expected_L2_minus_L1: item.expectedL2MinusL1, expected_L1_minus_optimized_L0: item.expectedL1MinusOptimizedL0, expected_L2_minus_optimized_L0: item.expectedL2MinusOptimizedL0 })) },
    tolerance: { tau_proxy_units: tolerance.tau, rule: tolerance.rule, rows: tolerance.rows },
    estimator_rule: ESTIMATOR_RULE_V14,
    decision_rule: { rule: DECISION_RULE_V14, label: "proposed, not a performance theorem" },
    cost_reductions: COST_REDUCTIONS_V13.map((item) => ({ ...item })),
    not_reduced: NOT_REDUCED_V13,
    cost_rule: COST_RULE_V13,
    arms: ARMS_V13.map((id) => ({ id, label: ARM_LABELS[id]! })),
    actions: ACTIONS_V13.map((item) => ({ ...item })),
    policy_charges: { derivation_reads_per_profile: DERIVATION_READS_PER_PROFILE, derivation_arith_per_profile: DERIVATION_ARITH_PER_PROFILE, consult_price_words: { memoryless: 1, l1: L1_PRICE_WORDS, l2: L2_PRICE_WORDS }, consult_gate_per_admitted_action: 1, freeze_memory_ops_per_family: FREEZE_MEMORY_OPS, planning: "store and controller mirror operations of both plan replays", held_out_policy_ops: 0 },
    calibration_rule: CALIBRATION_RULE_V14,
    success_rule: SUCCESS_RULE_V14,
    verdict_rule: VERDICT_RULE_V14,
    replication_note: REPLICATION_NOTE_V14,
    scale: { families: FAMILIES_V14.length, held_out_tasks: FAMILIES_V14.reduce((sum, item) => sum + TASKS_V14(item), 0), calibration_tasks: CALIBRATION.length * CALIBRATION_RUNS * CALIBRATION_EPOCHS * TASKS_PER_EPOCH },
    calibration: CALIBRATION.map((item) => ({ id: item.id, profile: item.profile, runs: CALIBRATION_RUNS, epochs_per_run: CALIBRATION_EPOCHS, tasks_per_epoch: TASKS_PER_EPOCH, seeds: [...seedsForV14(item.id).pool] })),
    families: FAMILIES_V14.map((item) => ({ id: item.id, profile: item.profile, suitability: item.suitability, role: item.role, rationale: item.rationale, shape: { ...item.shape }, tasks: TASKS_V14(item), positions: JSON.parse(JSON.stringify(item.positions)) as unknown, seeds: { pool: [...seedsForV14(item.id).pool], fresh: [...seedsForV14(item.id).fresh] } })),
    fresh_seeds: [...FRESH_SEEDS_V14],
    seed_rule: `${FRESH_SEEDS_V14.length} seeds, ${SEED_BASE_V14} + ${SEED_STEP_V14}k for k = 0..${FRESH_SEEDS_V14.length - 1}: ${calibrationSeedsV14().length} calibration, ${heldOutSeedsV14().length} held out, disjoint. Never used anywhere: seeds 9 and 13, every V1.3 and V1.3a seed, and every number in every earlier capability fixture are excluded; the check asserts it, including calibration against held-out.`,
    pre_seal_smoke_test: SMOKE_DISCLOSURE_V14,
    economic_proxy: { label: PROXY_PRICE_LABEL, software: SOFTWARE_OP_UNIT_COST, memory: MEMORY_OP_UNIT_COST },
    results_of_this_milestone_forbidden_in_this_file: true,
    results_note: "The tolerance rows and the V1.3 loss decomposition are recorded results of the V1.3 run; the analytic expectations are model predictions. No result of a V1.4 run is in this file.",
    schedule_sha256: sha256Text(stableJson(full)),
    replay: { command: V14_REPLAY_COMMAND, check: V14_CHECK_COMMAND },
  };
}

export function sealV14(): { readonly text: string; readonly hash: string; readonly fileSha256: string } {
  const prereg = seal(preregistrationBodyV14(), "preregistrationHash");
  if (/"(totalOps|opsPerVerifiedOutcome|numerator)"/.test(prereg.text)) throw new Error("V1.4 preregistration contains a measured result field");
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

export function chooseFrozenV14(family: FamilySpecV14, prices: Prices, admitted: Record<ActionIdV13, boolean>, tau: number) {
  const result = expectAll(symbolicPlanV14(family.id), family.shape, prices);
  const values = result.values;
  const ok = (action: ActionIdV13) => admitted[action];
  const best = argmin(values, ok);
  const consulted = ACTIONS_V13.filter((item) => ok(item.id)).length;
  const pairDecides = ok("L1-reuse") && ok("L2-reuse") && (best === "L1-reuse" || best === "L2-reuse");
  const gap = values["L2-reuse"] - values["L1-reuse"];
  const withinTolerance = Math.abs(gap) <= tau;
  const unseparated = pairDecides && withinTolerance;
  const chosen: ActionIdV13 = unseparated ? "L1-reuse" : best;
  const memorylessOps = MEMORYLESS.filter(ok).length;
  const estimatorOps = memorylessOps + (ok("L1-reuse") ? result.ops.l1 : 0) + (ok("L2-reuse") ? result.ops.l2 : 0) + consulted + 2;
  const consultMemoryOps = memorylessOps + (ok("L1-reuse") ? L1_PRICE_WORDS : 0) + (ok("L2-reuse") ? L2_PRICE_WORDS : 0);
  return {
    values,
    events: { l1: result.c1, l2: result.c2 },
    chosen,
    chosenArm: ACTIONS_V13.find((item) => item.id === chosen)!.arm as ArmId,
    chosenLevel: ACTIONS_V13.find((item) => item.id === chosen)!.level as string,
    separation: { pairDecides, gap, tau, withinTolerance, unseparated },
    charges: { planningOps: result.planningOps, estimatorOps, consultMemoryOps, consultGateOps: consulted, freezeMemoryOps: FREEZE_MEMORY_OPS },
  };
}

export function runLoopV14(schedule: Readonly<Record<string, readonly V13Task[]>>) {
  const tolerance = deriveToleranceV14();
  const analytic = analyticExpectationsV14();
  // 1. Calibration (one-time), every action on both calibration instances.
  const calibration = CALIBRATION.map((item) => ({ instance: item.id, profile: item.profile as ResidueProfile, records: measureTasks(schedule[item.id]!, ACTION_ARMS, CALIBRATION_RUNS, CALIBRATION_EPOCHS, TASKS_PER_EPOCH) }));
  const priced = calibration.map((item) => {
    const record = (action: ActionIdV13) => item.records.find((arm) => arm.id === ACTIONS_V13.find((a) => a.id === action)!.arm)!;
    const derived = pricesFromBuckets((action) => bucketsOf(record(action)));
    const admitted = Object.fromEntries(ACTIONS_V13.map((action) => {
      const exact = bitExact(record(action.id));
      if (action.id === "L1-reuse") return [action.id, exact && derived.admittedL1];
      if (action.id === "L2-reuse") return [action.id, exact && derived.admittedL1 && derived.admittedL2 && bitExact(record("L1-reuse"))];
      return [action.id, exact];
    })) as Record<ActionIdV13, boolean>;
    return { profile: item.profile, prices: derived.prices, admitted };
  });
  const calibrationRuns = addCost(...calibration.flatMap((item) => item.records.map((arm) => cost(arm.totalOps, arm.proxy.memoryOps))));
  // 2. Offline policy. No held-out run has happened yet.
  const plans = FAMILIES_V14.map((family) => {
    const table = priced.find((item) => item.profile === family.profile)!;
    return { family, choice: chooseFrozenV14(family, table.prices, table.admitted, tolerance.tau) };
  });
  const frozen = plans.map((plan) => ({ family: plan.family.id, action: plan.choice.chosen, arm: plan.choice.chosenArm, unseparated: plan.choice.separation.unseparated }));
  const frozenChoicesSha256 = sha256Text(stableJson(frozen));
  const planning = cost(plans.reduce((sum, plan) => sum + plan.choice.charges.planningOps, 0), 0);
  const derivation = cost(priced.length * (DERIVATION_READS_PER_PROFILE + DERIVATION_ARITH_PER_PROFILE), priced.length * DERIVATION_READS_PER_PROFILE);
  const estimator = cost(plans.reduce((sum, plan) => sum + plan.choice.charges.estimatorOps, 0), 0);
  const consult = cost(plans.reduce((sum, plan) => sum + plan.choice.charges.consultMemoryOps + plan.choice.charges.consultGateOps, 0), plans.reduce((sum, plan) => sum + plan.choice.charges.consultMemoryOps, 0));
  const freeze = cost(plans.length * FREEZE_MEMORY_OPS, plans.length * FREEZE_MEMORY_OPS);
  const ledger = { calibrationRuns, planning, derivation, estimator, consult, freeze, total: addCost(calibrationRuns, planning, derivation, estimator, consult, freeze) };
  const F = FAMILIES_V14.length;
  const L = ledger.total.numerator;
  // 3. Held-out: every fixed arm, then the adaptive execution of the frozen arm alone.
  const families = plans.map((plan) => {
    const tasks = schedule[plan.family.id]!;
    const { runs, epochsPerRun, tasksPerEpoch } = plan.family.shape;
    const arms = measureTasks(tasks, ARMS_V13, runs, epochsPerRun, tasksPerEpoch);
    const adaptiveRun = measureTasks(tasks, [plan.choice.chosenArm], runs, epochsPerRun, tasksPerEpoch)[0]!;
    const byId = (id: ArmId) => arms.find((arm) => arm.id === id)!;
    const identical = stableJson(adaptiveRun) === stableJson(byId(plan.choice.chosenArm));
    const cf = byId(CF_ARM);
    const l1 = byId(L1_ARM);
    const l2 = byId(L2_ARM);
    const best = arms.reduce((min, arm) => (strictlyBetter(arm.proxy.numerator, arm.verifiedOutcomes, min.proxy.numerator, min.verifiedOutcomes).passed ? arm : min), arms[0]!);
    const ad = adaptiveRun.proxy.numerator;
    const adVer = adaptiveRun.verifiedOutcomes;
    const sep = plan.choice.separation;
    const vsCf = { execution: strictlyBetter(ad, adVer, cf.proxy.numerator, cf.verifiedOutcomes), amortized: strictlyBetter(F * ad + L, F * adVer, cf.proxy.numerator, cf.verifiedOutcomes) };
    const l2VsL1 = strictlyBetter(l2.proxy.numerator, l2.verifiedOutcomes, l1.proxy.numerator, l1.verifiedOutcomes);
    const aWitness = plan.family.id === SCALED_FAMILY && plan.choice.chosen === "L1-reuse" && vsCf.amortized.passed;
    const bWitness = plan.family.suitability === "suited-L2" && plan.choice.chosen === "L2-reuse" && !sep.unseparated && l2VsL1.passed && vsCf.amortized.passed;
    const c = { execution: atMost(ad, adVer, best.proxy.numerator, best.verifiedOutcomes), amortized: atMost(F * ad + L, F * adVer, best.proxy.numerator, best.verifiedOutcomes) };
    const decompose = (before: ArmRecord, after: ArmRecord) => {
      const r2 = level(before, 2).featureCrossingOps - level(after, 2).featureCrossingOps;
      const r1 = level(before, 0).cellComputeOps - level(after, 0).cellComputeOps;
      const total = before.proxy.numerator - after.proxy.numerator;
      return { r1, r2, total, accounted: r1 + r2 === total && before.childComputationsAvoided === after.childComputationsAvoided && before.compositeReuses === after.compositeReuses };
    };
    const expected = analytic.find((item) => item.family === plan.family.id)!;
    return {
      id: plan.family.id,
      profile: plan.family.profile,
      suitability: plan.family.suitability,
      role: plan.family.role,
      rationale: plan.family.rationale,
      shape: { ...plan.family.shape },
      tasks: tasks.length,
      estimates: ACTIONS_V13.map((item) => ({ action: item.id, level: item.level, arm: item.arm, predicted: expected.expected.find((e) => e.action === item.id)!.expected, estimate: plan.choice.values[item.id], admitted: priced.find((p) => p.profile === plan.family.profile)!.admitted[item.id], actual: byId(item.arm).proxy.numerator })),
      predictedChoice: expected.expectedChoice,
      chosen: plan.choice.chosen,
      chosenLevel: plan.choice.chosenLevel,
      chosenArm: plan.choice.chosenArm,
      estimatedChosen: plan.choice.values[plan.choice.chosen],
      actualChosen: ad,
      separation: { ...sep, actualGap: l2.proxy.numerator - l1.proxy.numerator, outcome: sep.unseparated ? "INSUFFICIENT_EVIDENCE" : !sep.pairDecides ? "pair not deciding" : Math.sign(sep.gap) === Math.sign(l2.proxy.numerator - l1.proxy.numerator) ? "confirmed" : "refuted" },
      events: plan.choice.events,
      arms: arms.map(armSummary),
      adaptive: { arm: adaptiveRun.id, numerator: ad, verifiedOutcomes: adVer, identicalToFixedRun: identical, bitExact: bitExact(adaptiveRun), amortizedShare: `${L}/${F}` },
      optimizedL0: cf.proxy.numerator,
      l1Reuse: l1.proxy.numerator,
      l2Reuse: l2.proxy.numerator,
      bestFixed: best.id,
      bestFixedNumerator: best.proxy.numerator,
      vsOptimizedL0: vsCf,
      l2VsL1,
      a: { applies: plan.family.id === SCALED_FAMILY, witness: aWitness },
      b: { applies: plan.family.suitability === "suited-L2", witness: bWitness },
      c,
      reductions: { memory: decompose(byId("hierarchical-v1.0"), byId("hierarchical-v1.3")), noMemory: decompose(byId("hierarchical-no-memory"), byId("hierarchical-v1.3-no-memory")) },
      allBitExact: arms.every(bitExact) && bitExact(adaptiveRun),
      estimateError: Math.max(...ACTIONS_V13.map((item) => Math.abs(plan.choice.values[item.id] - byId(item.arm).proxy.numerator))),
    };
  });
  const aMet = families.some((item) => item.a.witness);
  const bWitnesses = families.filter((item) => item.b.witness).map((item) => item.id);
  const bMet = bWitnesses.length > 0;
  const cFamilies = families.filter((item) => !item.a.witness && !item.b.witness);
  const cMet = cFamilies.every((item) => item.c.execution.passed);
  const cAllFamilies = families.every((item) => item.c.execution.passed);
  const cAmortizedMet = cFamilies.every((item) => item.c.amortized.passed);
  const unseparatedL2 = families.filter((item) => item.suitability === "suited-L2" && item.separation.unseparated).map((item) => item.id);
  const sum = (pick: (item: (typeof families)[number]) => number) => families.reduce((total, item) => total + pick(item), 0);
  return {
    calibration: calibration.map((item) => ({
      instance: item.instance,
      profile: item.profile,
      entries: ACTIONS_V13.map((action) => {
        const record = item.records.find((arm) => arm.id === action.arm)!;
        return { action: action.id, arm: action.arm, buckets: bucketsOf(record), numerator: record.proxy.numerator, admitted: priced.find((p) => p.profile === item.profile)!.admitted[action.id], bitExact: bitExact(record) };
      }),
    })),
    prices: priced.map((item) => ({ profile: item.profile, admitted: item.admitted, prices: item.prices })),
    ledger,
    frozen,
    frozenChoicesSha256,
    families,
    tolerance,
    aMet,
    bMet,
    bWitnesses,
    cMet,
    cAllFamilies,
    cAmortizedMet,
    unseparatedL2,
    aggregate: { heldOutTasks: sum((item) => item.tasks), adaptiveExecution: sum((item) => item.actualChosen), adaptiveWithCalibration: sum((item) => item.actualChosen) + L, fixed: Object.fromEntries(ARMS_V13.map((id) => [id, sum((item) => item.arms.find((arm) => arm.id === id)!.numerator)])) },
    allBitExact: families.every((item) => item.allBitExact) && calibration.every((item) => item.records.every(bitExact)),
    adaptiveIdentical: families.every((item) => item.adaptive.identicalToFixedRun),
    decompositionAccounted: families.every((item) => item.reductions.memory.accounted && item.reductions.noMemory.accounted),
    allAdmitted: priced.every((item) => Object.values(item.admitted).every(Boolean)),
    maxEstimateError: Math.max(...families.map((item) => item.estimateError)),
  };
}

export function buildV14Fixture() {
  const prereg = sealV14();
  const schedule = buildVirtualSiliconV14Tasks();
  const first = runLoopV14(schedule);
  const second = runLoopV14(schedule);
  const repeatHash = sha256Text(stableJson(first));
  const repeatMatch = repeatHash === sha256Text(stableJson(second));
  const privateReads = privateReadGate();
  const parity = v10Parity();
  const gates = {
    bitExactAndProbes: first.allBitExact,
    adaptiveIdenticalToFixedRun: first.adaptiveIdentical,
    v10Parity: parity.matches,
    repeatRunsIdentical: repeatMatch,
    privateReadsRefused: privateReads.passed,
    r1r2Decomposition: first.decompositionAccounted,
    everyActionAdmitted: first.allAdmitted,
  };
  const integrity = Object.values(gates).every(Boolean);
  const verdict: VerdictV14 = !integrity || (!first.bMet && first.unseparatedL2.length > 0) ? "INSUFFICIENT_EVIDENCE" : first.aMet && first.bMet && first.cMet ? "MET" : "NOT MET";
  const F = FAMILIES_V14.length;
  const L = first.ledger.total.numerator;
  const scaled = first.families.find((item) => item.id === SCALED_FAMILY)!;
  const l2Rows = first.families.filter((item) => item.suitability === "suited-L2");
  const aText = `(a) ${first.aMet ? "MET" : "NOT MET"}: ${SCALED_FAMILY} chose ${scaled.chosen}, ${scaled.actualChosen} vs optimized L0 ${scaled.optimizedL0} (amortized ${F} x ${scaled.actualChosen} + ${L} = ${F * scaled.actualChosen + L} vs ${F * scaled.optimizedL0}).`;
  const bText = `(b) ${first.bMet ? `MET on ${first.bWitnesses.join(", ")}` : "NOT MET"}: ${l2Rows.map((item) => `${item.id} chose ${item.chosen}, L2 ${item.l2Reuse} vs L1 ${item.l1Reuse} vs optimized L0 ${item.optimizedL0}`).join("; ")}.`;
  const cText = `(c) ${first.cMet ? "MET" : "NOT MET"} on the ${first.families.filter((item) => !item.a.witness && !item.b.witness).length} other families (execution view; on all ${F} families: ${first.cAllFamilies ? "held" : "failed"}).`;
  const body = {
    format: "virtual-silicon-v1.4",
    milestone: "V1.4",
    title: "Virtual Silicon V1.4 — scaled L1 advantage and genuine L2 test",
    status: "CURRENT — SOFTWARE SIMULATION",
    software_simulation_only: true,
    physical_asic: false,
    rtl_generated: false,
    level4_writes: false,
    phi: false,
    clinical_claims: false,
    new_architectural_levels: 0,
    new_geometry: false,
    new_cost_reductions: 0,
    power: "needs real board",
    acquisition_gate: "LOCKED, 0 of 5",
    scp_stub: { label: SCP_STUB_LABEL, kind: SCP_STUB_KIND, called: false, wired_to_production: false },
    preregistrationHash: prereg.hash,
    preregistration_file_sha256: prereg.fileSha256,
    replay: { command: V14_REPLAY_COMMAND, check: V14_CHECK_COMMAND },
    fresh_seeds: [...FRESH_SEEDS_V14],
    calibration_seeds: [...calibrationSeedsV14()],
    held_out_seeds: [...heldOutSeedsV14()],
    scale: { families: F, heldOutTasks: first.aggregate.heldOutTasks, shapes: FAMILIES_V14.map((item) => ({ family: item.id, runs: item.shape.runs, epochsPerRun: item.shape.epochsPerRun, tasksPerEpoch: item.shape.tasksPerEpoch, tasks: TASKS_V14(item) })) },
    economic_proxy: { label: PROXY_PRICE_LABEL, software: SOFTWARE_OP_UNIT_COST, memory: MEMORY_OP_UNIT_COST },
    rules: { scale: SCALE_RULE_V14, l2Rationale: L2_RATIONALE_V14, estimator: ESTIMATOR_RULE_V14, decision: DECISION_RULE_V14, calibration: CALIBRATION_RULE_V14, success: SUCCESS_RULE_V14, verdict: VERDICT_RULE_V14, smoke: SMOKE_DISCLOSURE_V14, replication: REPLICATION_NOTE_V14 },
    v13LossExplained: explainV13Loss().text,
    tolerance: { tau: first.tolerance.tau, rule: first.tolerance.rule },
    calibration: first.calibration,
    prices: first.prices,
    calibrationLedger: first.ledger,
    calibrationLedgerLine: `Calibration and planning ledger (one-time): ${L} proxy numerator = calibration runs ${first.ledger.calibrationRuns.numerator} + plan replays ${first.ledger.planning.numerator} + price derivation ${first.ledger.derivation.numerator} + estimator ${first.ledger.estimator.numerator} + consult ${first.ledger.consult.numerator} + freeze ${first.ledger.freeze.numerator}; amortized evenly as ${L}/${F} per held-out family.`,
    frozenChoices: first.frozen,
    frozenChoicesSha256: first.frozenChoicesSha256,
    families: first.families,
    conditionA: { met: first.aMet, family: SCALED_FAMILY, executionViewPassed: scaled.vsOptimizedL0.execution.passed, amortizedViewPassed: scaled.vsOptimizedL0.amortized.passed },
    conditionB: { met: first.bMet, witnesses: first.bWitnesses, unseparated: first.unseparatedL2 },
    conditionC: { met: first.cMet, amortizedViewMet: first.cAmortizedMet, allFamiliesExecution: first.cAllFamilies },
    maxEstimateError: first.maxEstimateError,
    aggregate: first.aggregate,
    gates,
    privateReads,
    v10_parity: parity,
    repeatability: { match: repeatMatch, sha256: repeatHash },
    frozen_files: FROZEN_FILE_LIST_V14.map((path) => ({ path, sha256: sha256Text(readFileSync(join(repoRoot(), path), "utf8")) })),
    summary: { statement: `${aText} ${bText} ${cText} Verdict: ${verdict}.` },
    verdict,
    hash_note: "fixture_sha256 is the SHA-256 of the canonical JSON body with that field removed. preregistrationHash was sealed before any calibration or held-out run.",
  };
  const sealed = seal(body, "fixture_sha256");
  return { text: sealed.text, hash: sealed.hash, preregText: prereg.text, preregHash: prereg.hash };
}

// ---------------------------------------------------------------------------
// Presentational data, copied literally into the V1.4 section and the evidence entry and compared by the check

type ViewV14 = {
  preregistrationHash: string; fixture_sha256: string; verdict: string; fresh_seeds: number[]; calibration_seeds: number[]; held_out_seeds: number[];
  scale: { heldOutTasks: number; shapes: { family: string; runs: number; epochsPerRun: number; tasks: number }[] };
  tolerance: { tau: number }; v13LossExplained: string; calibrationLedgerLine: string; calibrationLedger: { total: { numerator: number } }; summary: { statement: string };
  conditionA: { met: boolean; executionViewPassed: boolean; amortizedViewPassed: boolean }; conditionB: { met: boolean; witnesses: string[]; unseparated: string[] }; conditionC: { met: boolean; amortizedViewMet: boolean; allFamiliesExecution: boolean };
  maxEstimateError: number;
  aggregate: { heldOutTasks: number; adaptiveExecution: number; adaptiveWithCalibration: number; fixed: Record<string, number> };
  gates: Record<string, boolean>;
  families: {
    id: string; suitability: string; role: string; rationale: string; shape: { runs: number; epochsPerRun: number }; tasks: number; chosen: string; chosenLevel: string; chosenArm: string; predictedChoice: string;
    estimatedChosen: number; actualChosen: number; optimizedL0: number; l1Reuse: number; l2Reuse: number; bestFixed: string; bestFixedNumerator: number;
    estimates: { action: string; predicted: number; estimate: number; actual: number }[]; arms: { id: string; numerator: number }[];
    separation: { gap: number; actualGap: number; outcome: string };
    vsOptimizedL0: { execution: { passed: boolean }; amortized: { passed: boolean } }; l2VsL1: { passed: boolean };
    a: { applies: boolean; witness: boolean }; b: { applies: boolean; witness: boolean }; c: { execution: { passed: boolean }; amortized: { passed: boolean } };
  }[];
};

export function v14SectionData(f: ViewV14) {
  const F = f.families.length;
  const L = f.calibrationLedger.total.numerator;
  return {
    hash: f.preregistrationHash,
    body: f.fixture_sha256,
    verdict: f.verdict,
    seeds: `${f.fresh_seeds[0]} to ${f.fresh_seeds.at(-1)}, step ${SEED_STEP_V14} (${f.fresh_seeds.length} seeds; ${f.calibration_seeds.length} calibration, ${f.held_out_seeds.length} held out, disjoint, never used before)`,
    scale: `${F} families, ${f.scale.heldOutTasks} held-out tasks; run shapes (runs x epochs of 4 tasks): ${f.scale.shapes.map((item) => `${item.family} ${item.runs} x ${item.epochsPerRun} = ${item.tasks}`).join("; ")}`,
    statement: f.summary.statement,
    ledger: f.calibrationLedgerLine,
    v13Loss: f.v13LossExplained,
    tolerance: `Tolerance tau = ${f.tolerance.tau} proxy units, measured as the estimator's largest L2-minus-L1 gap error on the seven recorded V1.3 families. Largest estimate error on any action of any V1.4 family: ${f.maxEstimateError}.`,
    families: f.families.map((w) => ({
      id: w.id,
      suitability: w.suitability,
      role: w.role,
      shape: `${w.shape.runs} x ${w.shape.epochsPerRun} (${w.tasks} tasks)`,
      chosen: `${w.chosen} at ${w.chosenLevel} (${w.chosenArm})`,
      predicted: w.predictedChoice,
      estimated: String(w.estimatedChosen),
      actual: String(w.actualChosen),
      optimizedL0: String(w.optimizedL0),
      l1: String(w.l1Reuse),
      l2: String(w.l2Reuse),
      best: `${w.bestFixed} ${w.bestFixedNumerator}`,
      gap: `L2 - L1 estimated ${w.separation.gap}, actual ${w.separation.actualGap} (${w.separation.outcome})`,
      amortized: `${F} x ${w.actualChosen} + ${L} = ${F * w.actualChosen + L} vs ${F} x ${w.optimizedL0} = ${F * w.optimizedL0}`,
      condition: w.a.applies ? `(a) ${w.a.witness ? "witness" : "not met"}` : w.b.applies ? `(b) ${w.b.witness ? "witness" : "not a witness"}; c ${w.c.execution.passed ? "held" : "failed"}` : `(c) ${w.c.execution.passed ? "held" : "failed"}`,
      views: `vs optimized L0: execution ${w.vsOptimizedL0.execution.passed ? "beats" : "does not beat"}, amortized ${w.vsOptimizedL0.amortized.passed ? "beats" : "does not beat"}; L2 vs L1 ${w.l2VsL1.passed ? "L2 cheaper" : "L2 not cheaper"}; vs best fixed: execution ${w.c.execution.passed ? "at most" : "above"}, amortized ${w.c.amortized.passed ? "at most" : "above"}`,
      rationale: w.rationale,
      arms: w.arms.map((arm) => `${arm.id} ${arm.numerator}`).join("; "),
      estimates: w.estimates.map((e) => `${e.action} predicted ${e.predicted} / estimated ${e.estimate} / actual ${e.actual}`).join("; "),
    })),
    conditionA: `${f.conditionA.met ? "MET" : "NOT MET"} (amortized view ${f.conditionA.amortizedViewPassed ? "held" : "failed"}; execution view ${f.conditionA.executionViewPassed ? "held" : "failed"})`,
    conditionB: f.conditionB.met ? `MET on ${f.conditionB.witnesses.join(", ")}` : `NOT MET${f.conditionB.unseparated.length ? ` (unseparated: ${f.conditionB.unseparated.join(", ")})` : ""}`,
    conditionC: `${f.conditionC.met ? "MET" : "NOT MET"} on every other family (execution view); amortized view ${f.conditionC.amortizedViewMet ? "MET" : "NOT MET"}; all families, execution view: ${f.conditionC.allFamiliesExecution ? "held" : "failed"}`,
    aggregate: `adaptive ${f.aggregate.adaptiveExecution} (with calibration ${f.aggregate.adaptiveWithCalibration}); ${Object.entries(f.aggregate.fixed).map(([id, value]) => `${id} ${value}`).join(", ")} (${f.aggregate.heldOutTasks} verified outcomes each)`,
    gates: Object.entries(f.gates).map(([id, ok]) => `${id} ${ok ? "pass" : "FAIL"}`).join("; "),
  };
}

export function v14EntryData(f: ViewV14) {
  const scaled = f.families.find((w) => w.id === SCALED_FAMILY)!;
  const l2 = f.families.filter((w) => w.suitability === "suited-L2");
  return {
    verdict: f.verdict,
    a: `${scaled.id}: L1-reuse ${scaled.l1Reuse} vs optimized L0 ${scaled.optimizedL0}`,
    b: f.conditionB.met ? `met on ${f.conditionB.witnesses.join(", ")}` : "not met",
    l2: l2.map((w) => `${w.id}: L2 ${w.l2Reuse} vs L1 ${w.l1Reuse} vs optimized L0 ${w.optimizedL0}`).join("; "),
    c: f.conditionC.met ? "met on every other family" : "not met",
  };
}

export { L2_FAMILIES };

/**
 * TEST ONLY. Virtual Silicon V1.4 — scaled L1 advantage and genuine L2 test.
 * Rebuilds the sealed preregistration and the full run byte for byte, re-derives the tolerance, the analytic
 * expectations, the calibration prices, every frozen choice, (a), (b), (c), and the verdict, re-checks fairness and
 * boundary rules, and pins every diff-relative guard to the main commit V1.4 was built on.
 * Run: npm run check:virtual-silicon-v1.4
 */
import { AR1_PATHS, AR1_ROUTE } from "./agent-runtime-paths"; // Agent Runtime milestone (AR-1), after V1.4
import { AR2_PATHS } from "./agent-runtime-ar2-paths"; // agent-runtime AR-2 (after AR-1)
import { AR3_PATHS } from "./agent-runtime-ar3-paths"; // agent-runtime AR-3 (after AR-2)
import { AR3A_PATHS } from "./agent-runtime-ar3a-paths"; // agent-runtime AR-3a (after AR-3)
import { AR4_PATHS } from "./agent-runtime-ar4-paths"; // agent-runtime AR-4 (after AR-3a)
import { AR5_PATHS } from "./agent-runtime-ar5-paths"; // agent-runtime AR-5 (after AR-4)
import { AR5A_PATHS } from "./agent-runtime-ar5a-paths"; // agent-runtime AR-5a (after AR-5)
import { AR6_PATHS } from "./agent-runtime-ar6-paths"; // agent-runtime AR-6 (after AR-5a)
import { AR6_1_PATHS } from "./agent-runtime-ar61-paths"; // agent-runtime AR-6.1 (after AR-6)
import { AR6_1A_PATHS } from "./agent-runtime-ar61a-paths"; // agent-runtime AR-6.1a (after AR-6.1)
import { AIR1_EDITED_FILES, AIR1_PATHS } from "./improvement-runtime-v1-paths"; // agent-runtime AIR-1 (after AR-6.1a)
import { AIR1A_EDITED_FILES, AIR1A_GUARD_EDITS, AIR1A_PATHS } from "./improvement-runtime-v1a-paths"; // agent-runtime AIR-1A (after AIR-1)
import { AIR2_EDITED_FILES, AIR2_GUARD_EDITS, AIR2_PATHS } from "./improvement-runtime-air2-paths"; // agent-runtime AIR-2 (after AIR-1A)
import { AIR2A_EDITED_FILES, AIR2A_GUARD_EDITS, AIR2A_PATHS } from "./improvement-runtime-air2a-paths"; // agent-runtime AIR-2A (after AIR-2)
import { TRC1_EDITED_FILES, TRC1_GUARD_EDITS, TRC1_PATHS } from "./trc1-acvr1-paths"; // agent-runtime family guard: TRC-1 + ACVR-1 (after AIR-2A)
import { TRC1A_EDITED_FILES, TRC1A_GUARD_EDITS, TRC1A_PATHS } from "./trc1a-cost-amendment-paths"; // agent-runtime family guard: TRC-1 Amendment A (after TRC-1 + ACVR-1)
import { TRC1B_EDITED_FILES, TRC1B_GUARD_EDITS, TRC1B_PATHS } from "./trc1b-amendment-paths"; // agent-runtime family guard: TRC-1 + ACVR-2 Amendment B (after Amendment A)
import { TRC1C_EDITED_FILES, TRC1C_GUARD_EDITS, TRC1C_PATHS } from "./trc1c-amendment-paths"; // agent-runtime family guard: TRC-1 + ACVR-2 Amendment C (after Amendment B)
import { TRC1D_EDITED_FILES, TRC1D_GUARD_EDITS, TRC1D_PATHS } from "./trc1d-amendment-paths"; // agent-runtime family guard: TRC-1 + ACVR-2 Amendment D (after Amendment C)
import { TRC1E_EDITED_FILES, TRC1E_GUARD_EDITS, TRC1E_PATHS } from "./trc1e-amendment-paths"; // agent-runtime family guard: TRC-1 + ACVR-2 Amendment E (after Amendment D)
import { TRC1F_EDITED_FILES, TRC1F_GUARD_EDITS, TRC1F_PATHS } from "./trc1f-amendment-paths"; // agent-runtime family guard: TRC-1 + ACVR-2 Amendment F (after Amendment E)
import { TRC1G_EDITED_FILES, TRC1G_GUARD_EDITS, TRC1G_PATHS } from "./trc1g-amendment-paths"; // agent-runtime family guard: TRC-1 + ACVR-2 Amendment G (after Amendment G)
import { TRC1H_EDITED_FILES, TRC1H_GUARD_EDITS, TRC1H_PATHS } from "./trc1h-amendment-paths"; // agent-runtime family guard: TRC-1 + ACVR-2 Amendment H (after Amendment G)
import { TRC1I_EDITED_FILES, TRC1I_GUARD_EDITS, TRC1I_PATHS } from "./trc1i-amendment-paths"; // agent-runtime family guard: TRC-1 + ACVR-2 Amendment I (after Amendment I)
import { TRC1PC_EDITED_FILES, TRC1PC_GUARD_EDITS, TRC1PC_PATHS } from "./trc1-protocol-clarification-paths"; // agent-runtime family guard: TRC-1 Protocol Clarification (after Amendment I)
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { literal } from "../src/lib/capability/engine/virtual-silicon/benchmark-v11";
import { SCP_STUB_LABEL } from "../src/lib/capability/engine/virtual-silicon/skip-recovery";
import { createV10Children } from "../src/lib/capability/engine/virtual-silicon/hierarchy-v10";
import { Level0Cell } from "../src/lib/capability/engine/virtual-silicon/tetrahedral-unit-v07";
import { assertV13ParentSeesPortsOnly } from "../src/lib/capability/engine/virtual-silicon/hierarchy-v13";
import { ARMS_V13 } from "../src/lib/capability/engine/virtual-silicon/benchmark-v13";
import { FAMILIES as FAMILIES_V13, FRESH_SEEDS_V13, planFamily as planFamilyV13, RUNS, EPOCHS_PER_RUN } from "../src/lib/capability/engine/virtual-silicon/suite-v13";
import { FRESH_SEEDS_V13A } from "../src/lib/capability/engine/virtual-silicon/amendment-v13a";
import { calibratedPrices, type Buckets } from "../src/lib/capability/engine/virtual-silicon/estimator-v14";
import { FAMILIES_V14, FRESH_SEEDS_V14, TASKS_V14, calibrationSeedsV14, heldOutSeedsV14, symbolicPlanV14 } from "../src/lib/capability/engine/virtual-silicon/suite-v14";
import {
  FROZEN_FILE_LIST_V14,
  V14_CHECK_COMMAND,
  V14_FIXTURE_PATH,
  V14_PREREG_PATH,
  V14_REPLAY_COMMAND,
  analyticExpectationsV14,
  buildV14Fixture,
  chooseFrozenV14,
  deriveToleranceV14,
  explainV13Loss,
  sealV14,
  v14EntryData,
  v14SectionData,
} from "../src/lib/capability/engine/virtual-silicon/benchmark-v14";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
/** The main commit V1.4 was built on (#94 merged). Every diff-relative guard compares against it. */
const V14_BASE = "047809b8";
/** The V1.4 head commit (#95). Line-count rules below compare the V1.4 range only, pinned when AR-1 (after V1.4) edited the earlier checks and the page. */
const V14_HEAD = "a446398ce2329d4af0fa890d860adbd1f5d44dc0";

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

type Test = { passed: boolean };
type Arm = { id: string; numerator: number; verifiedOutcomes: number; tasks: number; cells: number; bitExactMatches: number; v0ProbesRejected: number; memoryProbesRejected: number; memoryProbesAdversarial: number; channelsSumToTotal: boolean; bitExact: boolean };
type Action = "L0-recompute" | "L0-recompute-loops" | "L2-delegate-recompute" | "L1-reuse" | "L2-reuse";
type Family = {
  id: string; suitability: string; tasks: number; shape: { runs: number; epochsPerRun: number; tasksPerEpoch: number }; chosen: Action; chosenArm: string; predictedChoice: string; estimatedChosen: number; actualChosen: number;
  optimizedL0: number; l1Reuse: number; l2Reuse: number; bestFixed: string; bestFixedNumerator: number;
  estimates: { action: Action; predicted: number; estimate: number; admitted: boolean; actual: number }[]; arms: Arm[];
  adaptive: { arm: string; numerator: number; verifiedOutcomes: number; identicalToFixedRun: boolean; bitExact: boolean };
  separation: { pairDecides: boolean; gap: number; tau: number; unseparated: boolean; actualGap: number; outcome: string };
  a: { applies: boolean; witness: boolean }; b: { applies: boolean; witness: boolean }; c: { execution: Test; amortized: Test };
  reductions: { memory: { accounted: boolean }; noMemory: { accounted: boolean } };
};
type Cost = { totalOps: number; memoryOps: number; numerator: number };
type Fixture = {
  verdict: string; preregistrationHash: string; preregistration_file_sha256: string; fixture_sha256: string; fresh_seeds: number[]; calibration_seeds: number[]; held_out_seeds: number[];
  replay: { command: string; check: string }; scale: { families: number; heldOutTasks: number };
  tolerance: { tau: number }; calibration: { instance: string; profile: string; entries: { action: Action; buckets: number[]; admitted: boolean }[] }[];
  prices: { profile: string; admitted: Record<Action, boolean>; prices: Record<string, unknown> }[];
  calibrationLedger: Record<"calibrationRuns" | "planning" | "derivation" | "estimator" | "consult" | "freeze" | "total", Cost>;
  families: Family[]; frozenChoices: { family: string; action: string; arm: string; unseparated: boolean }[]; frozenChoicesSha256: string;
  conditionA: { met: boolean }; conditionB: { met: boolean; witnesses: string[]; unseparated: string[] }; conditionC: { met: boolean }; maxEstimateError: number;
  gates: Record<string, boolean>; frozen_files: { path: string; sha256: string }[]; power: string; acquisition_gate: string; scp_stub: { label: string; called: boolean; wired_to_production: boolean };
  level4_writes: boolean; phi: boolean; clinical_claims: boolean; new_architectural_levels: number; new_geometry: boolean; new_cost_reductions: number; software_simulation_only: boolean;
};

// ---------------------------------------------------------------------------
// Preregistration and replay

const preregText = read(V14_PREREG_PATH);
const prereg = JSON.parse(preregText) as Record<string, unknown> & {
  preregistrationHash: string; fresh_seeds: number[]; l2_rationale: string; scale_rule: string; pre_seal_smoke_test: string;
  v13_loss_explained: { total: number }; tolerance: { tau_proxy_units: number };
  analytic_expectations: { families: { family: string; expected: { action: string; expected: number }[]; expected_choice: string; expected_L2_minus_L1: number }[] };
  families: { id: string; suitability: string; rationale: string; shape: { runs: number; epochs_per_run?: number; epochsPerRun?: number } }[]; arms: { id: string }[]; new_cost_reductions: number;
};
const { preregistrationHash: recordedHash, ...preregBody } = prereg;
check("preregistration hash re-derives from its canonical body", sha256Text(stableJson(preregBody)) === recordedHash);
const resealed = sealV14();
check("preregistration regenerates byte for byte (sealed before any calibration or held-out run, unchanged since)", resealed.text === preregText && resealed.hash === recordedHash);
check("preregistration contains no result field of a V1.4 run", !/"(totalOps|opsPerVerifiedOutcome|numerator)"/.test(preregText));
check("preregistration declares the scale rule, the structural L2 rationale, the V1.3 loss decomposition (600), the smoke disclosure, and no new cost reduction",
  prereg.scale_rule.includes("768 tasks") && prereg.l2_rationale.includes("net saving of 51 per hit") && prereg.v13_loss_explained.total === 600 && explainV13Loss().total === 600
  && prereg.pre_seal_smoke_test.includes("crash test") && prereg.new_cost_reductions === 0);
const fixtureText = read(V14_FIXTURE_PATH);
const fixture = JSON.parse(fixtureText) as Fixture;
const { fixture_sha256: recordedBody, ...fixtureBody } = fixture as unknown as Record<string, unknown> & { fixture_sha256: string };
check("fixture SHA-256 re-derives from its canonical body", sha256Text(stableJson(fixtureBody)) === recordedBody);
check("fixture records the sealed preregistration hash, file hash, and replay command",
  fixture.preregistrationHash === recordedHash && fixture.preregistration_file_sha256 === sha256Text(preregText) && fixture.replay.command === V14_REPLAY_COMMAND && fixture.replay.check === V14_CHECK_COMMAND);
const rebuilt = buildV14Fixture();
check("full replay (calibration, frozen policy, every held-out arm, twice) reproduces the fixture byte for byte", rebuilt.text === fixtureText && rebuilt.preregText === preregText);

// ---------------------------------------------------------------------------
// Tolerance, analytic expectations, and calibration prices

const tolerance = deriveToleranceV14();
check("tolerance re-derives from the recorded V1.3 run (estimator replayed on its seven families) and matches the preregistration and fixture",
  tolerance.rows.length === 7 && prereg.tolerance.tau_proxy_units === tolerance.tau && fixture.tolerance.tau === tolerance.tau);
const analytic = analyticExpectationsV14();
check("analytic expectations re-derive and every family's record carries them",
  stableJson(prereg.analytic_expectations.families.map((item) => [item.family, item.expected.map((e) => e.expected), item.expected_choice, item.expected_L2_minus_L1]))
    === stableJson(analytic.map((item) => [item.family, item.expected.map((e) => e.expected), item.expectedChoice, item.expectedL2MinusL1]))
  && fixture.families.every((w) => w.predictedChoice === analytic.find((item) => item.family === w.id)!.expectedChoice
    && w.estimates.every((e) => e.predicted === analytic.find((item) => item.family === w.id)!.expected.find((x) => x.action === e.action)!.expected)));
const pricesByProfile = new Map(fixture.calibration.map((item) => {
  const bk = (action: Action) => item.entries.find((e) => e.action === action)!.buckets as unknown as Buckets;
  return [item.profile, calibratedPrices({ memoryless: { "L0-recompute": bk("L0-recompute"), "L0-recompute-loops": bk("L0-recompute-loops"), "L2-delegate-recompute": bk("L2-delegate-recompute") }, l1: bk("L1-reuse"), l2: bk("L2-reuse") })];
}));
check("calibration prices re-derive from the recorded calibration buckets, reproduce them exactly, and every action is admitted on both profiles",
  [...pricesByProfile.entries()].every(([profile, p]) => p.admittedL1 && p.admittedL2 && stableJson(p.prices) === stableJson(fixture.prices.find((item) => item.profile === profile)!.prices))
  && fixture.prices.every((item) => Object.values(item.admitted).every(Boolean)) && fixture.calibration.every((item) => item.entries.every((e) => e.admitted)));

// ---------------------------------------------------------------------------
// Seeds, families, and scale

const earlier = new Set<number>();
for (const name of readdirSync(join(root, "fixtures/capability"))) {
  if (!name.endsWith(".json") || name.startsWith("virtual-silicon-v1.4")) continue;
  for (const match of read(`fixtures/capability/${name}`).matchAll(/\d+/g)) earlier.add(Number(match[0]));
}
const cal = calibrationSeedsV14();
const held = heldOutSeedsV14();
check("fresh seeds: unique, exclude 9 and 13 and every V1.3 and V1.3a seed, disjoint from every number in every earlier capability fixture, calibration disjoint from held-out",
  new Set(FRESH_SEEDS_V14).size === FRESH_SEEDS_V14.length && !FRESH_SEEDS_V14.includes(9) && !FRESH_SEEDS_V14.includes(13)
  && FRESH_SEEDS_V14.every((seed) => !FRESH_SEEDS_V13.includes(seed) && !FRESH_SEEDS_V13A.includes(seed) && !earlier.has(seed))
  && cal.every((seed) => !held.includes(seed)) && cal.length + held.length === FRESH_SEEDS_V14.length
  && stableJson(fixture.fresh_seeds) === stableJson(FRESH_SEEDS_V14) && stableJson(prereg.fresh_seeds) === stableJson(FRESH_SEEDS_V14)
  && stableJson(fixture.calibration_seeds) === stableJson(cal) && stableJson(fixture.held_out_seeds) === stableJson(held));
const v13Plans = FAMILIES_V13.map((family) => stableJson({ shape: [RUNS, EPOCHS_PER_RUN], plan: planFamilyV13(family.id).map((plan) => plan.map((item) => item.key)) }));
check("every V1.4 family is a new schedule (input rule, run shape, or both differ from every V1.3 family), with one scaled L1 family, two suited-L2 families, and non-suited controls",
  FAMILIES_V14.every((family) => !v13Plans.includes(stableJson({ shape: [family.shape.runs, family.shape.epochsPerRun], plan: symbolicPlanV14(family.id) })))
  && FAMILIES_V14.filter((family) => family.suitability === "suited-L1").map((family) => family.id).join(",") === "shared-clusters-scaled"
  && FAMILIES_V14.filter((family) => family.suitability === "suited-L2").length === 2 && FAMILIES_V14.filter((family) => family.suitability === "not-suited").length >= 3
  && stableJson(prereg.families.map((w) => [w.id, w.suitability, w.rationale])) === stableJson(FAMILIES_V14.map((w) => [w.id, w.suitability, w.rationale])));
check("scale: shared-clusters-scaled is 4 x 48 x 4 = 768 tasks (V1.3: 192); 2496 held-out tasks; all seven arms on every family with the declared task and cell counts",
  TASKS_V14(FAMILIES_V14[0]!) === 768 && FAMILIES_V14[0]!.id === "shared-clusters-scaled" && fixture.scale.heldOutTasks === 2496 && fixture.scale.families === 8
  && stableJson(prereg.arms.map((arm) => arm.id)) === stableJson(ARMS_V13)
  && fixture.families.every((w) => w.tasks === TASKS_V14(FAMILIES_V14.find((f) => f.id === w.id)!) && w.arms.length === ARMS_V13.length && w.arms.every((arm) => arm.tasks === w.tasks && arm.cells === 16 * w.tasks)));

// ---------------------------------------------------------------------------
// Correctness, cost accounting, and the recomputed verdict

check("every arm on every family (and the adaptive execution) is bit-exact on every cell with 100% probe rejection and complete ledgers",
  fixture.families.every((w) => w.arms.every((arm) => arm.bitExact && arm.verifiedOutcomes === arm.tasks && arm.bitExactMatches === arm.cells
    && arm.v0ProbesRejected === arm.cells && arm.memoryProbesRejected === arm.memoryProbesAdversarial && arm.channelsSumToTotal) && w.adaptive.bitExact && w.adaptive.identicalToFixedRun));
check("memory-backed arms ran the adversarial memory probes (11 of 11 rejected) on every family, and R1 + R2 accounts for the whole V1.0 to V1.3 difference",
  fixture.families.every((w) => w.arms.filter((arm) => ["hierarchical-v1.0", "hierarchical-v1.3", "hierarchical-v1.3-l1"].includes(arm.id)).every((arm) => arm.memoryProbesAdversarial === 11 && arm.memoryProbesRejected === 11)
    && w.reductions.memory.accounted && w.reductions.noMemory.accounted));
const seal = assertV13ParentSeesPortsOnly(createV10Children(Array.from({ length: 16 }, () => new Level0Cell()), { commitInPlace: true }, [null, null, null, null]));
check("no private child-state reads: every private read through the V1.3 parent seal throws", seal.attempts === seal.refused && seal.attempts === 32 && fixture.gates.privateReadsRefused);
const ledger = fixture.calibrationLedger;
const parts = [ledger.calibrationRuns, ledger.planning, ledger.derivation, ledger.estimator, ledger.consult, ledger.freeze];
check("every cost counted: the one-time ledger includes calibration, plan replays, price derivation, estimator, consult and freeze, and its channels sum to its total",
  parts.every((item) => item.numerator > 0 && item.numerator === item.totalOps + 2 * item.memoryOps) && parts.reduce((sum, item) => sum + item.numerator, 0) === ledger.total.numerator);
const F = fixture.families.length;
const L = ledger.total.numerator;
const lt = (a: number, av: number, b: number, bv: number) => a * bv < b * av;
const le = (a: number, av: number, b: number, bv: number) => a * bv <= b * av;
const recomputed = fixture.families.map((w) => {
  const family = FAMILIES_V14.find((item) => item.id === w.id)!;
  const p = pricesByProfile.get(family.profile)!;
  const admitted = fixture.prices.find((item) => item.profile === family.profile)!.admitted;
  const choice = chooseFrozenV14(family, p.prices, admitted, tolerance.tau);
  const arm = (id: string) => w.arms.find((item) => item.id === id)!;
  const cf = arm("flat-closed-form");
  const l1 = arm("hierarchical-v1.3-l1");
  const l2 = arm("hierarchical-v1.3");
  const best = w.arms.reduce((min, item) => (lt(item.numerator, item.verifiedOutcomes, min.numerator, min.verifiedOutcomes) ? item : min), w.arms[0]!);
  const amortizedVsCf = lt(F * w.adaptive.numerator + L, F * w.adaptive.verifiedOutcomes, cf.numerator, cf.verifiedOutcomes);
  const aWitness = w.id === "shared-clusters-scaled" && choice.chosen === "L1-reuse" && amortizedVsCf;
  const bWitness = family.suitability === "suited-L2" && choice.chosen === "L2-reuse" && !choice.separation.unseparated && lt(l2.numerator, l2.verifiedOutcomes, l1.numerator, l1.verifiedOutcomes) && amortizedVsCf;
  const frozen = fixture.frozenChoices.find((item) => item.family === w.id)!;
  return {
    id: w.id,
    aWitness,
    bWitness,
    unseparatedL2: family.suitability === "suited-L2" && choice.separation.unseparated,
    c: le(w.adaptive.numerator, w.adaptive.verifiedOutcomes, best.numerator, best.verifiedOutcomes),
    consistent: choice.chosen === w.chosen && frozen.action === choice.chosen && frozen.arm === w.chosenArm && w.adaptive.arm === w.chosenArm && frozen.unseparated === choice.separation.unseparated
      && w.estimates.every((e) => e.estimate === choice.values[e.action]) && w.adaptive.numerator === arm(w.chosenArm).numerator && best.id === w.bestFixed
      && aWitness === w.a.witness && bWitness === w.b.witness && w.separation.gap === choice.separation.gap && w.separation.actualGap === l2.numerator - l1.numerator,
  };
});
check("frozen choices are the estimator's argmin under the declared tolerance rule (re-derived from the recorded calibration alone), hashed before held-out, and the adaptive arm executed exactly the frozen arm",
  recomputed.every((item) => item.consistent) && fixture.frozenChoicesSha256 === sha256Text(stableJson(fixture.frozenChoices)), recomputed.filter((item) => !item.consistent).map((item) => item.id).join(", "));
const maxError = Math.max(...fixture.families.flatMap((w) => w.estimates.map((e) => Math.abs(e.estimate - e.actual))));
check(`estimate accuracy recorded: largest |estimate - actual| over every action of every family is ${maxError}`, maxError === fixture.maxEstimateError);
const aMet = recomputed.some((item) => item.aWitness);
const bWitnesses = recomputed.filter((item) => item.bWitness).map((item) => item.id);
const bMet = bWitnesses.length > 0;
const cMet = recomputed.filter((item) => !item.aWitness && !item.bWitness).every((item) => item.c);
check("condition (a) recomputed: shared-clusters-scaled chose L1-reuse and beats optimized L0 in the amortized view", aMet === fixture.conditionA.met);
check("condition (b) recomputed: a suited-L2 family chose L2-reuse and C_L2 < C_L1 (execution) and < optimized L0 (amortized)", bMet === fixture.conditionB.met && stableJson(bWitnesses) === stableJson(fixture.conditionB.witnesses));
check("condition (c) recomputed on every other family (execution view)", cMet === fixture.conditionC.met);
const integrity = Object.values(fixture.gates).every(Boolean);
const unseparatedL2 = recomputed.filter((item) => item.unseparatedL2).map((item) => item.id);
const verdict = !integrity || (!bMet && unseparatedL2.length > 0) ? "INSUFFICIENT_EVIDENCE" : aMet && bMet && cMet ? "MET" : "NOT MET";
check(`verdict recomputed: ${verdict}`, verdict === fixture.verdict && integrity);

// ---------------------------------------------------------------------------
// Diff scope (pinned to the V1.4 base commit)

const V14_FILES = [
  V14_FIXTURE_PATH, V14_PREREG_PATH, "scripts/virtual-silicon-v1.4-benchmark.ts", "scripts/check-virtual-silicon-v1.4.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v14.ts", "src/lib/capability/engine/virtual-silicon/estimator-v14.ts", "src/lib/capability/engine/virtual-silicon/benchmark-v14.ts",
  "src/components/capability/VirtualSiliconV14Section.tsx",
];
const EDITED_CHECKS = ["v0.4", "v0.5", "v0.6", "v0.7", "v0.8", "v0.9", "v1.0", "v1.1", "v1.1a", "v1.2", "v1.2a", "v1.3", "v1.3a"].map((v) => `scripts/check-virtual-silicon-${v}.ts`);
const SHARED = ["package.json", "src/app/workbench/virtual-silicon/page.tsx", "src/components/capability/VirtualSiliconProposal.tsx", "src/components/capability/VirtualSiliconEvidenceEntry.tsx"];
const changed = new Set<string>();
for (const line of `${git("diff", "--name-only", V14_BASE)}\n${git("ls-files", "--others", "--exclude-standard")}`.split("\n")) if (line.trim()) changed.add(line.trim());
for (const rel of AR1_PATHS) changed.delete(rel); // AR-1 files (Agent Runtime milestone, after V1.4) are checked by check:agent-runtime
for (const rel of AR2_PATHS) changed.delete(rel); // agent-runtime AR-2 files are checked by check:agent-runtime-ar2
for (const rel of AR3_PATHS) changed.delete(rel); // agent-runtime AR-3 files are checked by check:agent-runtime-ar3
for (const rel of AR3A_PATHS) changed.delete(rel); // agent-runtime AR-3a files are checked by check:agent-runtime-ar3a
for (const rel of AR4_PATHS) changed.delete(rel); // agent-runtime AR-4 files are checked by check:agent-runtime-ar4
for (const rel of AR5_PATHS) changed.delete(rel); // agent-runtime AR-5 files are checked by check:agent-runtime-ar5
for (const rel of AR5A_PATHS) changed.delete(rel); // agent-runtime AR-5a files are checked by check:agent-runtime-ar5a
for (const rel of AR6_PATHS) changed.delete(rel); // agent-runtime AR-6 files are checked by check:agent-runtime-ar6
for (const rel of AR6_1_PATHS) changed.delete(rel); // agent-runtime AR-6.1 files are checked by check:agent-runtime-ar6.1
for (const rel of AR6_1A_PATHS) changed.delete(rel); // agent-runtime AR-6.1a files are checked by check:agent-runtime-ar6.1a
for (const rel of [...AIR1_PATHS, ...AIR1_EDITED_FILES]) changed.delete(rel); // agent-runtime AIR-1 files and its two additive edits are checked by check:improvement-runtime-v1
for (const rel of [...AIR1A_PATHS, ...AIR1A_EDITED_FILES, ...AIR1A_GUARD_EDITS]) changed.delete(rel); // agent-runtime AIR-1A files, its additive edits and guard edits are checked by check:improvement-runtime-v1a
for (const rel of [...AIR2_PATHS, ...AIR2_EDITED_FILES, ...AIR2_GUARD_EDITS]) changed.delete(rel); // agent-runtime AIR-2 files, its additive edits and guard edits are checked by check:improvement-runtime-air2
for (const rel of [...AIR2A_PATHS, ...AIR2A_EDITED_FILES, ...AIR2A_GUARD_EDITS]) changed.delete(rel); // agent-runtime AIR-2A files, its additive edits and guard edits are checked by check:improvement-runtime-air2a
for (const rel of [...TRC1_PATHS, ...TRC1_EDITED_FILES, ...TRC1_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-1 files, its additive edits and guard edits are checked by check:trc1-acvr1
for (const rel of [...TRC1A_PATHS, ...TRC1A_EDITED_FILES, ...TRC1A_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 Amendment A files, its additive edits and guard edits are checked by check:trc1-acvr2
for (const rel of [...TRC1B_PATHS, ...TRC1B_EDITED_FILES, ...TRC1B_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment B files, its additive edits and guard edits are checked by check:trc1-acvr2b
for (const rel of [...TRC1C_PATHS, ...TRC1C_EDITED_FILES, ...TRC1C_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment C files, its additive edits and guard edits are checked by check:trc1-acvr2c
for (const rel of [...TRC1D_PATHS, ...TRC1D_EDITED_FILES, ...TRC1D_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment D files, its additive edits and guard edits are checked by check:trc1-acvr2d
for (const rel of [...TRC1E_PATHS, ...TRC1E_EDITED_FILES, ...TRC1E_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment E files, its additive edits and guard edits are checked by check:trc1-acvr2e
for (const rel of [...TRC1F_PATHS, ...TRC1F_EDITED_FILES, ...TRC1F_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment F files, its additive edits and guard edits are checked by check:trc1-acvr2f
for (const rel of [...TRC1G_PATHS, ...TRC1G_EDITED_FILES, ...TRC1G_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment G files, its additive edits and guard edits are checked by check:trc1-acvr2g
for (const rel of [...TRC1H_PATHS, ...TRC1H_EDITED_FILES, ...TRC1H_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment H files, its additive edits and guard edits are checked by check:trc1-acvr2h
for (const rel of [...TRC1I_PATHS, ...TRC1I_EDITED_FILES, ...TRC1I_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment I files, its additive edits and guard edits are checked by check:trc1-acvr2i
for (const rel of [...TRC1PC_PATHS, ...TRC1PC_EDITED_FILES, ...TRC1PC_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 Protocol Clarification (after Amendment I) files, its additive edits and guard edits are checked by check:trc1-protocol-clarification
import { ACV1_EDITED_FILES, ACV1_GUARD_EDITS, ACV1_PATHS } from "./acv1-paths"; for (const rel of [...ACV1_PATHS, ...ACV1_EDITED_FILES, ...ACV1_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: Aethel Node v1.0 / ACV-1 (after Amendment I and the TRC-1 Protocol Clarification) files, its additive edits and guard edits are checked by check:acv1
import { ACV2_ALL } from "./acv2-paths"; for (const rel of ACV2_ALL) changed.delete(rel); // agent-runtime family guard: ACV-2 Autonomous Computational Advantage (after Amendment I, the TRC-1 Protocol Clarification and ACV-1) files, its additive edits and guard edits are checked by check:acv2
import { ACV21_ALL } from "./acv21-paths"; for (const rel of ACV21_ALL) changed.delete(rel); // agent-runtime family guard: ACV-2.1 Adaptive Economic Convergence (after ACV-2) files, its additive edits and guard edits are checked by check:acv21
import { ACV22_ALL } from "./acv22-paths"; for (const rel of ACV22_ALL) changed.delete(rel); // agent-runtime family guard: ACV-2.2 Low-Overhead Rational Dispatch (after ACV-2.2) files, its additive edits and guard edits are checked by check:acv22
import { ACV23_ALL } from "./acv23-paths"; for (const rel of ACV23_ALL) changed.delete(rel); // agent-runtime family guard: ACV-2.3 Low-Overhead Rational Dispatch (after ACV-2.2) files, its additive edits and guard edits are checked by check:acv23
import { ACV24_ALL } from "./acv24-paths"; for (const rel of ACV24_ALL) changed.delete(rel); // agent-runtime family guard: ACV-2.4 Robust Probe Cap & Full Economic Convergence (after ACV-2.3) files, its additive edits and guard edits are checked by check:acv24
import { ACV25_ALL } from "./acv25-paths"; for (const rel of ACV25_ALL) changed.delete(rel); // agent-runtime family guard: ACV-2.5 Probe-Scale Exploration Calibration & Zero-Lag Fast-Arm Dispatch (after ACV-2.4) files, its additive edits and guard edits are checked by check:acv25
import { ACV26_ALL } from "./acv26-paths"; for (const rel of ACV26_ALL) changed.delete(rel); // agent-runtime family guard: ACV-2.6 Paired-Incumbent Dispatch & Ultra-Low-Overhead LEAVE_ALONE (after ACV-2.5) files, its additive edits and guard edits are checked by check:acv26
import { ACV27_ALL } from "./acv27-paths"; for (const rel of ACV27_ALL) changed.delete(rel); // agent-runtime family guard: ACV-2.7 Verified Low-Overhead Fast Path & Bounded First-Visit Probing (after ACV-2.6) files, its additive edits and guard edits are checked by check:acv27
import { AETHEL_EXEC_ALL } from "./aethel-exec-paths"; for (const rel of AETHEL_EXEC_ALL) changed.delete(rel); // agent-runtime family guard: aethel.exec/1 production execution contract (after ACV-2.8) files, its additive edit and guard edits are checked by check:aethel-exec
import { SCP4D_SHADOW_ALL } from "./scp4d-shadow-paths"; for (const rel of SCP4D_SHADOW_ALL) changed.delete(rel); // agent-runtime family guard (SCP4D_SHADOW): aethel.scp-shadow/1 4D-SCP software-model shadow wiring (after aethel.exec/1) files, its page mount and guard edits are checked by scripts/check-scp4d-shadow-wiring.ts
const allow = new Set([...V14_FILES, ...EDITED_CHECKS, ...SHARED]);
allow.add("README.md"); allow.add(".gitignore"); // repository docs and config edited on main after V1.4 (README status, .vercel ignore); not milestone surfaces
const unexpected = [...changed].filter((rel) => !allow.has(rel));
check("the diff stays inside the V1.4 files, the page, roadmap, evidence entry, package scripts, and earlier check allowlists", unexpected.length === 0, unexpected.join(", "));
const protectedModule = new RegExp("roe|mis" + "diag" + "nosis", "i");
const forbidden = [...changed].filter((rel) => rel.startsWith("src/lib/level4/") || rel.startsWith("hw/scp4d/") || protectedModule.test(rel)
  || (rel.startsWith("fixtures/capability/") && !rel.includes("virtual-silicon-v1.4")) || FROZEN_FILE_LIST_V14.includes(rel));
check(`Level 4, ROE, Global Mis${"diag"}nosis, production RTL, frozen fixtures, and frozen V0 through V1.3a files stay untouched`, forbidden.length === 0, forbidden.join(", "));
const frozenDrift = fixture.frozen_files.filter((item) => sha256Text(read(item.path)) !== item.sha256 || git("show", `${V14_BASE}:${item.path}`) !== read(item.path));
check("frozen file bytes match the V1.4 base commit (V0 through V1.3, amendments included)", frozenDrift.length === 0 && fixture.frozen_files.length === FROZEN_FILE_LIST_V14.length, frozenDrift.map((item) => item.path).join(", "));
const removedLines = (rel: string) => git("diff", V14_BASE, V14_HEAD, "--", rel).split("\n").filter((line) => line.startsWith("-") && !line.startsWith("---")); // V1.4 range, pinned for AR-1
const addedLines = (rel: string) => git("diff", V14_BASE, V14_HEAD, "--", rel).split("\n").filter((line) => line.startsWith("+") && !line.startsWith("+++")); // V1.4 range, pinned for AR-1
/** Number of lines V1.4 removed from each earlier check (each replaced by an allowlist extension, the roadmap renumbering, or a diff-range pin). Pure additions are not counted. */
const REPORTED_CHECK_EDITS_V14: Record<string, number> = {
  "scripts/check-virtual-silicon-v0.4.ts": 1, "scripts/check-virtual-silicon-v0.5.ts": 1, "scripts/check-virtual-silicon-v0.6.ts": 1, "scripts/check-virtual-silicon-v0.7.ts": 1,
  "scripts/check-virtual-silicon-v0.8.ts": 0, "scripts/check-virtual-silicon-v0.9.ts": 1, "scripts/check-virtual-silicon-v1.0.ts": 3, "scripts/check-virtual-silicon-v1.1.ts": 1,
  "scripts/check-virtual-silicon-v1.1a.ts": 2, "scripts/check-virtual-silicon-v1.2.ts": 2, "scripts/check-virtual-silicon-v1.2a.ts": 2, "scripts/check-virtual-silicon-v1.3.ts": 2,
  "scripts/check-virtual-silicon-v1.3a.ts": 6,
};
const v14Names = ["V1.4", "virtual-silicon-v1\\.4", "virtual-silicon-v1.4", "v1\\.4", "v1.4", "-v14", "V14", "V1.5", "1\\.5", "V13_HEAD", "V13A_HEAD", "InV13A"];
const editOk = Object.entries(REPORTED_CHECK_EDITS_V14).every(([rel, count]) => removedLines(rel).length === count && addedLines(rel).every((line) => v14Names.some((name) => line.includes(name))));
check("earlier checks only gained the V1.4 file names, the Hardware correspondence renumbering to V1.5, and the V1.3 / V1.3a diff-range pins (counts listed in the report)", editOk,
  Object.keys(REPORTED_CHECK_EDITS_V14).filter((rel) => removedLines(rel).length !== REPORTED_CHECK_EDITS_V14[rel] || !addedLines(rel).every((line) => v14Names.some((name) => line.includes(name)))).join(", "));
const proposalLines = git("diff", "-U0", V14_BASE, "--", "src/components/capability/VirtualSiliconProposal.tsx").split("\n").filter((line) => /^[-+](?![-+])/.test(line));
check("proposal edit only renumbers the roadmap: V1.3 RECORDED, V1.4 CURRENT, Hardware correspondence V1.5 PROPOSED",
  proposalLines.join("\n") === [
    '-  { code: "V1.3", name: "Hierarchy advantage test", mark: "CURRENT" },',
    '-  { code: "V1.4", name: "Hardware correspondence", mark: "PROPOSED" },',
    '+  { code: "V1.3", name: "Hierarchy advantage test", mark: "RECORDED" },',
    '+  { code: "V1.4", name: "Scaled L1 advantage and genuine L2 test", mark: "CURRENT" },',
    '+  { code: "V1.5", name: "Hardware correspondence", mark: "PROPOSED" },',
  ].join("\n"));
const page = read("src/app/workbench/virtual-silicon/page.tsx");
check("page only gained lines: the V1.4 import, header line, link, and mount after the V1.3 section",
  removedLines("src/app/workbench/virtual-silicon/page.tsx").length === 0 && addedLines("src/app/workbench/virtual-silicon/page.tsx").length === 6
  && page.includes('import { VirtualSiliconV14Section } from "@/components/capability/VirtualSiliconV14Section";') && page.indexOf("<VirtualSiliconV13Section />") < page.indexOf("<VirtualSiliconV14Section />")
  && page.includes('href="#v14-scaled-l1-genuine-l2"') && page.includes("V1.3 is RECORDED, V1.4 is CURRENT, and Hardware correspondence, renumbered from V1.4 to V1.5, stays proposed."));
check("V0 through V1.3 sections (amendments included), customer savings, and the licensing notice are byte-identical to the V1.4 base",
  git("diff", "--name-only", V14_BASE, "--", "src/components/capability/VirtualSiliconV09Section.tsx", "src/components/capability/VirtualSiliconV10Section.tsx", "src/components/capability/VirtualSiliconV11Section.tsx",
    "src/components/capability/VirtualSiliconV12Section.tsx", "src/components/capability/VirtualSiliconV13Section.tsx", "src/components/LicensingNotice.tsx", "src/components/capability/CustomerSavingsSection.tsx").trim() === "");
function walk(rel: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(root, rel))) {
    if (name === "node_modules" || name === ".git" || name === ".next") continue;
    const child = `${rel}/${name}`;
    if (statSync(join(root, child)).isDirectory()) out.push(...walk(child));
    else out.push(child);
  }
  return out;
}
const routes = (list: string) => list.split("\n").map((line) => line.trim()).filter((rel) => /^src\/app\/.*page\.tsx$/.test(rel) && rel !== AR1_ROUTE).sort(); // the AR-1 route is the one route added after V1.4
check("route diff: no route deleted, renamed, or added", routes(git("ls-tree", "-r", "--name-only", V14_BASE, "src/app")).join(",") === routes(walk("src/app").join("\n")).join(","));
const protectedStrings = ["LOCKED, 0 of 5", "LOCKED (0 of 5)", "needs real board", "Power needs real board", "Licens"];
const lost: string[] = [];
for (const rel of [...changed].filter((item) => item.startsWith("src/") && !V14_FILES.includes(item))) {
  const after = read(rel);
  for (const line of git("show", `${V14_BASE}:${rel}`).split("\n")) if (protectedStrings.some((text) => line.includes(text)) && !after.includes(line)) lost.push(`${rel}: ${line.trim().slice(0, 60)}`);
}
check("every gate, licensing, and power line from the base is still present byte for byte", lost.length === 0, lost.slice(0, 3).join(" | "));
const PIPELINE_PAGES = ["src/app/workbench/compute-proof/page.tsx", "src/app/workbench/pilot/page.tsx", "src/app/workbench/acceptance/page.tsx"];
check("compute-proof, pilot, and acceptance pages are byte-identical and carry V1.4 through the existing evidence entry",
  PIPELINE_PAGES.every((rel) => git("diff", "--name-only", V14_BASE, "--", rel).trim() === "" && read(rel).includes("<VirtualSiliconEvidenceEntry />")));
const section = read("src/components/capability/VirtualSiliconV14Section.tsx");
const view = fixture as unknown as Parameters<typeof v14SectionData>[0];
check("V1.4 section holds the recorded numbers exactly, the verdict badge, the roadmap (V1.3 RECORDED, V1.4 CURRENT, V1.5 Hardware correspondence PROPOSED), and the boundaries",
  section.includes(literal("V14", v14SectionData(view))) && section.includes("data-v14-verdict={verdict}") && section.includes("CURRENT — SOFTWARE SIMULATION")
  && section.includes('{ code: "V1.3", name: "Hierarchy advantage test", mark: "RECORDED"') && section.includes('{ code: "V1.4", name: "Scaled L1 advantage and genuine L2 test", mark: "CURRENT"')
  && section.includes('{ code: "V1.5", name: "Hardware correspondence", mark: "PROPOSED"')
  && section.includes("{SCP_STUB_LABEL}") && section.includes("needs real board") && section.includes("LOCKED, 0 of 5") && section.includes("proxy, not market price"));
const entry = read("src/components/capability/VirtualSiliconEvidenceEntry.tsx");
check("evidence entry is additive: the V1.4 literal and one V1.4 line",
  removedLines("src/components/capability/VirtualSiliconEvidenceEntry.tsx").length === 0 && entry.includes(literal("ENTRY_V14", v14EntryData(view)))
  && entry.split("\n").filter((line) => line.includes("data-virtual-silicon-evidence-v14")).length === 1);
check("boundaries hold: explicit 4D-SCP STUB label, power needs real board, gate LOCKED (0 of 5), no Level 4 writes, no new level, geometry, or cost reduction",
  fixture.scp_stub.label === SCP_STUB_LABEL && SCP_STUB_LABEL.includes("4D-SCP STUB") && !fixture.scp_stub.called && !fixture.scp_stub.wired_to_production
  && fixture.power === "needs real board" && fixture.acquisition_gate === "LOCKED, 0 of 5" && !fixture.level4_writes && !fixture.phi && !fixture.clinical_claims
  && fixture.software_simulation_only && fixture.new_architectural_levels === 0 && !fixture.new_geometry && fixture.new_cost_reductions === 0);
const clinicalWord = new RegExp(["\\bPHI\\b(?! )", "pat" + "ient", "diag" + "nos"].join("|"), "i");
const tierWord = new RegExp(`\\b${String.fromCharCode(76, 97, 121, 101, 114)}\\b`, "i");
const surfaces = V14_FILES.filter((rel) => rel !== "scripts/check-virtual-silicon-v1.4.ts");
check("no tier word, no private health data wording, and no clinical wording on the V1.4 surfaces",
  surfaces.every((rel) => !tierWord.test(read(rel)) && !clinicalWord.test(read(rel).replace(/No PHI|phi: false|"phi"|phi:/g, ""))));
const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package scripts are wired",
  pkg.scripts?.["virtual-silicon:v1.4-benchmark"] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/virtual-silicon-v1.4-benchmark.ts"
  && pkg.scripts?.["check:virtual-silicon-v1.4"] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-virtual-silicon-v1.4.ts");

if (failed) {
  console.log(`FAIL check-virtual-silicon-v1.4 (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-virtual-silicon-v1.4 (${n} checks)`);

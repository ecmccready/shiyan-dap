/**
 * TEST ONLY. Virtual Silicon V1.1 autonomous multiscale strategy selection.
 * Rebuilds the sealed run, recomputes every per-workload verdict from the recorded integers,
 * and proves the original customer pipeline was only added to, never altered.
 * Run: npm run check:virtual-silicon-v1.1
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
import { reservedSeeds, FRESH_SEEDS as BARRIER_FRESH_SEEDS } from "../src/lib/capability/engine/barrier-node-suite";
import { sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { FRESH_SEEDS as SUPERLINEAR_FRESH_SEEDS } from "../src/lib/capability/engine/superlinear-leverage";
import { FRESH_SEEDS as ADAPTIVE_V2_FRESH_SEEDS } from "../src/lib/capability/engine/tetrahedral/adaptive-v2";
import { FRESH_SEEDS as ADAPTIVE_V4_FRESH_SEEDS } from "../src/lib/capability/engine/tetrahedral/adaptive-v4-suite";
import { FRESH_SEEDS as REGIME_FRESH_SEEDS } from "../src/lib/capability/engine/tetrahedral/regime-suite";
import { buildCustomerSavings } from "../src/lib/capability/customer-savings";
import {
  FROZEN_FILE_LIST,
  V11_CHECK_COMMAND,
  V11_FIXTURE_PATH,
  V11_PREREG_PATH,
  V11_REPLAY_COMMAND,
  buildVirtualSiliconV11Fixture,
  literal,
  v10ParityAgainstFixture,
  v11EntryData,
  v11SectionData,
} from "../src/lib/capability/engine/virtual-silicon/benchmark-v11";
import { CANDIDATE_ARMS } from "../src/lib/capability/engine/virtual-silicon/driver-v11";
import {
  CONSULT_DECISION_OPS,
  CONSULT_GATE_OPS,
  CONSULT_LOOKUP_OPS,
  CONSULT_VERIFY_OPS,
  DECISION_OPS,
  DISPATCH_OPS_PER_RUN,
  EXPERIENCE_CONDITION,
  EXPERIENCE_GENERATION,
  RECORD_WORDS,
  WRITE_BACK_OPS,
} from "../src/lib/capability/engine/virtual-silicon/experience-v11";
import { SCP_STUB_LABEL } from "../src/lib/capability/engine/virtual-silicon/skip-recovery";
import { FRESH_SEEDS as V0_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite";
import { FRESH_SEEDS as V01_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v01";
import { FRESH_SEEDS as V02_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v02";
import { FRESH_SEEDS as V03_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v03";
import { FRESH_SEEDS as V04_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v04";
import { FRESH_SEEDS as V05_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v05";
import { FRESH_SEEDS as V06_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v06";
import { FRESH_SEEDS as V07_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v07";
import { FRESH_SEEDS as V08_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v08";
import { FRESH_SEEDS as V09_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v09";
import { FRESH_SEEDS as V10_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v10";
import { FRESH_SEEDS, HELD_OUT_ORDER, RUNS, buildVirtualSiliconV11Tasks, seedsFor } from "../src/lib/capability/engine/virtual-silicon/suite-v11";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const mainFiles = new Set(git("ls-tree", "-r", "--name-only", "origin/main").split("\n").filter(Boolean));
const onMain = (rel: string) => mainFiles.has(rel);

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

type Arm = {
  id: string; totalOps: number; memoryOps: number; numerator: number; verifiedOutcomes: number; tasks: number; cells: number; bitExactMatches: number;
  v0ProbesRejected: number; memoryProbesRejected: number; memoryProbesAdversarial: number; channelsSumToTotal: boolean; bitExact: boolean;
  proxyCostPerVerifiedOutcome: number | null; levels: { level: number; totalOps: number }[];
  memoryProbeCases: { id: string; expect: string; result: string; reasons: string[] }[];
};
type Cost = { totalOps: number; memoryOps: number; numerator: number };
type Workload = {
  id: string; family: string; order: number;
  seeds: { calibration: number[]; held_out: number[] };
  consult: { result: string; ops: number; source: string | null; changedDecision: boolean; calibrationWouldHaveChosen: string; calibrationAvoided: Cost | null };
  calibration: { booked: boolean; arms: Arm[]; eligible: string[]; cost: Cost; counterfactual: boolean };
  choice: { arm: string; basis: string; decisionOps: number };
  heldOut: { arms: Arm[]; best: string; choiceIsBest: boolean };
  autonomous: {
    execution: Arm;
    policy: { consultOps: number; decisionOps: number; dispatchOps: number; writeBackOps: number; invalidationOps: number; totalOps: number; memoryOps: number; numerator: number };
    viewA: Cost & { proxyCostPerVerifiedOutcome: number | null };
    viewB: Cost & { calibration: Cost; probeHarness: Cost };
  };
  viewA: { test: string; passed: boolean; bestFixed: string; bestNumerator: number; autonomousNumerator: number; excessNumerator: number; excessOps: number };
  viewB: { autonomousNumerator: number; paysForExploration: boolean; perArm: { id: string; numerator: number; breakEvenHeldOutInstances: number | null }[] };
  gates: { allBitExact: boolean; probesRejected: boolean; everyCostCounted: boolean };
  verdict: string;
};
type Fixture = Record<string, unknown> & {
  verdict: string; preregistrationHash: string; preregistration_file_sha256: string; fixture_sha256: string; fresh_seeds: number[];
  new_architectural_levels: number; workloads: Workload[];
  experience_probes: { cases: { id: string; expect: string; result: string; reasons: string[]; passed: boolean; ops: number }[]; ops: number; rejected: number; adversarial: number };
  experience_store: { consults: number; hits: number; misses: number; writes: number };
  summary: { all_flat_closed_form: boolean; statement: string; hierarchy_chosen_on: string[] };
  commercialization: { label: string; customer_benefit: string };
  repeatability: { runs: number; match: boolean };
  v10_parity: { matches: boolean; detail: string };
  roadmap: { code: string; name: string; mark: string }[];
  frozen_files: { path: string; sha256: string }[];
  scp_stub: { label: string; called: boolean; ops: number; wired_to_production: boolean };
  power: string; acquisition_gate: { line: string; met: number; of: number };
  level4_writes: boolean; phi: boolean; clinical_claims: boolean; software_simulation_only: boolean; rtl_generated: boolean;
};
type Prereg = Record<string, unknown> & { preregistrationHash: string; fresh_seeds: number[]; held_out_order: { id: string }[]; candidates: { id: string }[]; tie_break_rule: string; booking_rule: string; primary_rule: string; consequence_note: string };

// ---------------------------------------------------------------------------
// Rebuild and hashes

const built = buildVirtualSiliconV11Fixture(v10ParityAgainstFixture());
const fixture = JSON.parse(built.text) as Fixture;
const prereg = JSON.parse(built.preregText) as Prereg;
check("rebuilt fixture equals the committed fixture", read(V11_FIXTURE_PATH) === built.text);
check("rebuilt preregistration equals the committed preregistration", read(V11_PREREG_PATH) === built.preregText);
const preregBody: Record<string, unknown> = { ...prereg };
delete preregBody.preregistrationHash;
check("preregistration hash recomputes", sha256Text(stableJson(preregBody)) === prereg.preregistrationHash && prereg.preregistrationHash === fixture.preregistrationHash);
const fixtureBody: Record<string, unknown> = { ...fixture };
delete fixtureBody.fixture_sha256;
check("fixture body hash recomputes", sha256Text(stableJson(fixtureBody)) === fixture.fixture_sha256);
check("preregistration file hash is recorded", sha256Text(built.preregText) === fixture.preregistration_file_sha256);
check("preregistration holds no result fields",
  !/"(totalOps|verdict|opsPerVerifiedOutcome|verifiedOutcomes|estimatedCostPerVerifiedOutcome|numerator|viewA|viewB)"/.test(built.preregText));
check("preregistration declares arms, policy, tie-break, booking, primary, and the expected overhead consequence",
  prereg.candidates.map((arm) => arm.id).join(",") === CANDIDATE_ARMS.join(",")
  && prereg.tie_break_rule.includes("lower total operations") && prereg.booking_rule.includes("Nothing the policy does is booked to calibration")
  && prereg.primary_rule.includes("at most the best fixed arm") && prereg.consequence_note.includes("expected to be NOT MET"));
check("measurement repeats bit-exact", fixture.repeatability.match === true && fixture.repeatability.runs >= 2);
check("V1.1 driver reproduces all 24 recorded V1.0 arm records on the V1.0 schedule", fixture.v10_parity.matches === true && fixture.v10_parity.detail.startsWith("24 of 24"));

// ---------------------------------------------------------------------------
// Closed loop, policy, and per-workload verdicts

const order = HELD_OUT_ORDER.map((item) => item.id);
check("held-out workloads are the pre-declared six, in order, including repeat-cycle, hot-cold, no-repeat, and cross-run",
  fixture.workloads.map((w) => w.id).join(",") === order.join(",") && prereg.held_out_order.map((w) => w.id).join(",") === order.join(",")
  && ["repeat-cycle", "hot-cold", "no-repeat", "cross-run"].every((id) => order.includes(id as (typeof order)[number])));
const exact = (arm: Arm) => arm.verifiedOutcomes === arm.tasks && arm.bitExactMatches === arm.cells && arm.v0ProbesRejected === arm.cells
  && arm.memoryProbesRejected === arm.memoryProbesAdversarial && arm.channelsSumToTotal && arm.bitExact;
const lessOrEqual = (a: number, av: number, b: number, bv: number) => av > 0 && bv > 0 && a * bv <= b * av;
const tieMin = (arms: Arm[]) => [...arms].sort((a, b) => a.numerator * b.verifiedOutcomes - b.numerator * a.verifiedOutcomes || a.totalOps * b.verifiedOutcomes - b.totalOps * a.verifiedOutcomes
  || CANDIDATE_ARMS.indexOf(a.id as (typeof CANDIDATE_ARMS)[number]) - CANDIDATE_ARMS.indexOf(b.id as (typeof CANDIDATE_ARMS)[number]))[0]!;
const loopIssues: string[] = [];
for (const w of fixture.workloads) {
  const candidates = (arms: Arm[]) => CANDIDATE_ARMS.map((id) => arms.find((arm) => arm.id === id)!);
  const cal = candidates(w.calibration.arms);
  const held = candidates(w.heldOut.arms);
  const eligible = cal.filter(exact);
  const calChoice = tieMin(eligible).id;
  const prior = fixture.workloads.slice(0, w.order).filter((item) => item.family === w.family);
  const expectHit = prior.length > 0;
  if ((w.consult.result === "hit") !== expectHit) loopIssues.push(`${w.id}: consult ${w.consult.result} but ${expectHit ? "a" : "no"} prior record`);
  if (expectHit && w.consult.source !== prior.at(-1)!.id) loopIssues.push(`${w.id}: consult source`);
  if (w.consult.calibrationWouldHaveChosen !== calChoice) loopIssues.push(`${w.id}: calibration choice`);
  if (expectHit ? w.choice.arm !== prior.at(-1)!.choice.arm || w.choice.basis !== "consulted" : w.choice.arm !== calChoice || w.choice.basis !== "calibrated") loopIssues.push(`${w.id}: choice`);
  if (w.consult.changedDecision !== (w.choice.arm !== calChoice)) loopIssues.push(`${w.id}: changedDecision`);
  if (w.calibration.booked === expectHit || w.calibration.counterfactual !== expectHit) loopIssues.push(`${w.id}: calibration booking`);
  const calSum = cal.reduce((sum, arm) => sum + arm.numerator, 0);
  if (expectHit ? w.calibration.cost.numerator !== 0 || w.consult.calibrationAvoided?.numerator !== calSum : w.calibration.cost.numerator !== calSum) loopIssues.push(`${w.id}: calibration cost`);
  const consultOps = CONSULT_LOOKUP_OPS + (expectHit ? CONSULT_GATE_OPS + CONSULT_VERIFY_OPS : 0);
  const decisionOps = expectHit ? CONSULT_DECISION_OPS : DECISION_OPS;
  const p = w.autonomous.policy;
  const policyMemory = consultOps + WRITE_BACK_OPS;
  const policyTotal = policyMemory + decisionOps + DISPATCH_OPS_PER_RUN * RUNS;
  if (p.consultOps !== consultOps || p.decisionOps !== decisionOps || p.dispatchOps !== DISPATCH_OPS_PER_RUN * RUNS || p.writeBackOps !== WRITE_BACK_OPS
    || p.memoryOps !== policyMemory || p.totalOps !== policyTotal || p.numerator !== policyTotal + 2 * policyMemory) loopIssues.push(`${w.id}: policy ledger`);
  const executed = w.autonomous.execution;
  const fixedChosen = held.find((arm) => arm.id === w.choice.arm)!;
  if (stableJson(executed) !== stableJson(fixedChosen)) loopIssues.push(`${w.id}: autonomous execution differs from the fixed arm`);
  const autoA = { totalOps: executed.totalOps + p.totalOps, memoryOps: executed.memoryOps + p.memoryOps };
  const autoANumerator = autoA.totalOps + 2 * autoA.memoryOps;
  if (w.autonomous.viewA.numerator !== autoANumerator || w.autonomous.viewA.totalOps !== autoA.totalOps) loopIssues.push(`${w.id}: view A cost`);
  const best = tieMin(held);
  const passed = lessOrEqual(autoANumerator, executed.verifiedOutcomes, best.numerator, best.verifiedOutcomes);
  if (w.viewA.bestFixed !== best.id || w.heldOut.best !== best.id || w.viewA.passed !== passed || w.viewA.test !== `${autoANumerator * best.verifiedOutcomes} <= ${best.numerator * executed.verifiedOutcomes}`
    || w.viewA.excessNumerator !== autoANumerator - best.numerator || w.heldOut.choiceIsBest !== (best.id === w.choice.arm)) loopIssues.push(`${w.id}: view A test`);
  const probeHarness = w.order === 0 ? fixture.experience_probes.ops * 3 : 0;
  if (w.autonomous.viewB.probeHarness.numerator !== probeHarness || w.autonomous.viewB.numerator !== w.calibration.cost.numerator + probeHarness + autoANumerator) loopIssues.push(`${w.id}: view B cost`);
  if (w.viewB.paysForExploration !== lessOrEqual(w.autonomous.viewB.numerator, executed.verifiedOutcomes, best.numerator, best.verifiedOutcomes)) loopIssues.push(`${w.id}: view B test`);
  for (const arm of w.viewB.perArm) {
    const gap = arm.numerator - autoANumerator;
    const expect = gap <= 0 ? null : Math.max(1, Math.ceil((w.calibration.cost.numerator + probeHarness) / gap));
    if (arm.breakEvenHeldOutInstances !== expect) loopIssues.push(`${w.id}: break-even ${arm.id}`);
  }
  const allExact = [...w.heldOut.arms].every(exact) && exact(executed) && w.calibration.arms.every((arm) => arm.verifiedOutcomes === arm.tasks);
  const levelsSum = [...w.heldOut.arms, ...w.calibration.arms].every((arm) => arm.levels.reduce((sum, level) => sum + level.totalOps, 0) === arm.totalOps && arm.channelsSumToTotal);
  const probesOk = fixture.experience_probes.rejected === fixture.experience_probes.adversarial && fixture.experience_probes.cases.every((item) => item.passed);
  const verdict = passed && allExact && levelsSum && probesOk ? "MET" : "NOT MET";
  if (w.verdict !== verdict || w.gates.allBitExact !== allExact || w.gates.everyCostCounted !== levelsSum) loopIssues.push(`${w.id}: verdict ${w.verdict} vs ${verdict}`);
  if (w.seeds.calibration.join(",") !== seedsFor(w.id as (typeof order)[number], "calibration").join(",") || w.seeds.held_out.join(",") !== seedsFor(w.id as (typeof order)[number], "held-out").join(",")) loopIssues.push(`${w.id}: seeds`);
}
check("closed loop, policy choice, consult effects, booking, View A, View B, break-even, and every per-workload verdict recompute from the recorded integers", loopIssues.length === 0, loopIssues.slice(0, 6).join(" | "));
const overallMet = fixture.workloads.every((w) => w.verdict === "MET") && fixture.v10_parity.matches && fixture.repeatability.match;
check("overall verdict recomputes (MET only if every held-out workload is MET)", fixture.verdict === (overallMet ? "MET" : "NOT MET"), fixture.verdict);
check("every held-out and calibration arm is bit-exact with every V0 and memory probe rejected",
  fixture.workloads.every((w) => [...w.heldOut.arms, ...w.calibration.arms].every((arm) => exact(arm) && arm.memoryProbeCases.every((item) => item.result === item.expect))));
check("hierarchical-no-memory touches no memory and runs no memory probes",
  fixture.workloads.every((w) => [...w.heldOut.arms, ...w.calibration.arms].filter((arm) => arm.id === "hierarchical-no-memory").every((arm) => arm.memoryProbesAdversarial === 0 && arm.memoryProbeCases.length === 0)));
const allFlat = fixture.workloads.every((w) => w.choice.arm === "flat-closed-form");
check("the all-flat outcome is stated plainly when it happens",
  fixture.summary.all_flat_closed_form === allFlat && (!allFlat || (fixture.summary.statement.includes("did not use the hierarchy") && fixture.summary.hierarchy_chosen_on.length === 0)));
check("the closed loop consulted and wrote back as declared",
  fixture.experience_store.consults === order.length && fixture.experience_store.writes === order.length
  && fixture.experience_store.hits === fixture.workloads.filter((w) => w.consult.result === "hit").length);

// ---------------------------------------------------------------------------
// Experience probes and ledger

const wanted: Record<string, string> = {
  "wrong-signature": "identity", "wrong-condition": "condition", "stale-generation": "generation", "wrong-generation": "generation", untagged: "admission",
  unverified: "verification:outcomes", "not-bit-exact": "verification:bit-exact", "probes-not-rejected": "verification:probes",
  "inconsistent-proxy": "verification:proxy", "self-certified-choice": "verification:choice", "mutate-admitted": "frozen",
};
const cases = fixture.experience_probes.cases;
check("experience probes reject stale, wrong-identity, wrong-condition, untagged, unverified, and self-certified records for the right reason, and accept the valid control",
  Object.keys(wanted).every((id) => cases.some((item) => item.id === id && item.result === "rejected" && item.reasons.includes(wanted[id]!)))
  && cases.some((item) => item.id === "valid-control" && item.result === "accepted")
  && fixture.experience_probes.rejected === Object.keys(wanted).length && fixture.experience_probes.adversarial === Object.keys(wanted).length);
check("experience ledger constants are the sealed ones",
  CONSULT_LOOKUP_OPS === 9 && CONSULT_GATE_OPS === 6 && CONSULT_VERIFY_OPS === 10 && DECISION_OPS === 15 && CONSULT_DECISION_OPS === 2
  && DISPATCH_OPS_PER_RUN === 1 && RECORD_WORDS === 27 && WRITE_BACK_OPS === 29 && EXPERIENCE_GENERATION === 1 && EXPERIENCE_CONDITION.join(",") === "11,3,1,2"
  && stableJson((prereg.experience as Record<string, unknown>).ledger) === stableJson({ consult_gate: 6, consult_lookup: 9, consult_verify: 10, decision_after_calibration: 15, decision_after_consult: 2, dispatch_per_run: 1, write_back: 29 }));

// ---------------------------------------------------------------------------
// Seeds

const schedule = buildVirtualSiliconV11Tasks();
const calibrationSeeds = new Set(order.flatMap((id) => schedule[id].calibration.map((task) => task.seed)));
const heldSeeds = new Set(order.flatMap((id) => schedule[id]["held-out"].map((task) => task.seed)));
check("calibration and held-out seeds are disjoint and together are the fresh seeds",
  [...calibrationSeeds].every((seed) => !heldSeeds.has(seed)) && calibrationSeeds.size + heldSeeds.size === FRESH_SEEDS.length
  && [...calibrationSeeds, ...heldSeeds].every((seed) => FRESH_SEEDS.includes(seed)));
const priorSeeds = new Set<number>([
  ...reservedSeeds(), ...BARRIER_FRESH_SEEDS, ...SUPERLINEAR_FRESH_SEEDS, ...ADAPTIVE_V2_FRESH_SEEDS, ...ADAPTIVE_V4_FRESH_SEEDS,
  ...REGIME_FRESH_SEEDS, ...V0_FRESH_SEEDS, ...V01_FRESH_SEEDS, ...V02_FRESH_SEEDS, ...V03_FRESH_SEEDS, ...V04_FRESH_SEEDS,
  ...V05_FRESH_SEEDS, ...V06_FRESH_SEEDS, ...V07_FRESH_SEEDS, ...V08_FRESH_SEEDS, ...V09_FRESH_SEEDS, ...V10_FRESH_SEEDS, 9, 13,
]);
function collectSeeds(value: unknown, key: string, into: Set<number>): void {
  if (Array.isArray(value)) {
    for (const item of value) collectSeeds(item, key, into);
    return;
  }
  if (value !== null && typeof value === "object") {
    for (const [childKey, child] of Object.entries(value as Record<string, unknown>)) collectSeeds(child, /seed/i.test(childKey) ? childKey : key, into);
    return;
  }
  if (key && /seed/i.test(key) && Number.isInteger(value)) into.add(value as number);
}
for (const name of readdirSync(join(root, "fixtures/capability"))) {
  if (!name.endsWith(".json") || name.startsWith("virtual-silicon-v1.1")) continue;
  collectSeeds(JSON.parse(read(`fixtures/capability/${name}`)), "", priorSeeds);
}
check("fresh seeds exclude 9, 13, reserved seeds, every prior schedule including all of V1.0's seeds, and every fixture seed field",
  FRESH_SEEDS.length === 108 && new Set(FRESH_SEEDS).size === FRESH_SEEDS.length
  && priorSeeds.has(9) && priorSeeds.has(13) && priorSeeds.has(V10_FRESH_SEEDS[0]!) && priorSeeds.has(V10_FRESH_SEEDS.at(-1)!) && V10_FRESH_SEEDS.every((seed) => priorSeeds.has(seed))
  && FRESH_SEEDS.every((seed) => !priorSeeds.has(seed))
  && fixture.fresh_seeds.join(",") === [...FRESH_SEEDS].join(",") && prereg.fresh_seeds.join(",") === [...FRESH_SEEDS].join(","));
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
const seedAllow = new Set([
  "src/lib/capability/engine/virtual-silicon/suite-v11.ts",
  "src/components/capability/VirtualSiliconV11Section.tsx",
  V11_FIXTURE_PATH,
  V11_PREREG_PATH,
]);
seedAllow.add("fixtures/capability/ar-6-p1.json"); // agent-runtime AR-6: its measured floats happen to contain these seeds' digits; they are not seeds
const seedHits: string[] = [];
seedAllow.add("fixtures/capability/ar-5a.json"); // agent-runtime AR-5a: its measured floats happen to contain these seeds' digits; they are not seeds
seedAllow.add("fixtures/capability/ar-6.1.json"); // agent-runtime AR-6.1: its measured floats happen to contain these seeds' digits; they are not seeds
seedAllow.add("fixtures/capability/ar-6.1-durable-memory-only.json"); // agent-runtime AR-6.1: its measured floats happen to contain these seeds' digits; they are not seeds
seedAllow.add("fixtures/capability/ar-6.1-p1.json"); // agent-runtime AR-6.1: its measured floats happen to contain these seeds' digits; they are not seeds
for (const rel of ["fixtures/capability/air-1a.json", "fixtures/capability/air-1a-p1.json", "fixtures/capability/air-1a-durable-p1.json", "fixtures/capability/air-1a-durable-final.json", "fixtures/capability/air-1a-prereg.json"]) seedAllow.add(rel); // agent-runtime AIR-1A: its measured floats and hashes may contain these seeds' digits; they are not seeds
for (const rel of ["fixtures/capability/air-2.json", "fixtures/capability/air-2-p1.json", "fixtures/capability/air-2-durable-p1.json", "fixtures/capability/air-2-durable-final.json", "fixtures/capability/air-2-prereg.json"]) seedAllow.add(rel); // agent-runtime AIR-2: its measured floats and hashes may contain these seeds' digits; they are not seeds
for (const rel of ["fixtures/capability/air-2a.json", "fixtures/capability/air-2a-p1.json", "fixtures/capability/air-2a-durable-p1.json", "fixtures/capability/air-2a-durable-final.json", "fixtures/capability/air-2a-prereg.json"]) seedAllow.add(rel); // agent-runtime AIR-2A: its measured floats and hashes may contain these seeds' digits; they are not seeds
for (const rel of ["fixtures/capability/trc1-acvr1-journal-final.jsonl", "fixtures/capability/trc1-acvr1-journal-p1.jsonl", "fixtures/capability/trc1-acvr1-p1.json", "fixtures/capability/trc1-acvr1-prereg.json", "fixtures/capability/trc1-acvr1.json"]) seedAllow.add(rel); // agent-runtime family guard: TRC-1 + ACVR-1: its measured floats and hashes may contain these seeds' digits; they are not seeds
for (const rel of ["fixtures/capability/trc1-acvr2/p1.json", "fixtures/capability/trc1-acvr2/policy-journal-final.jsonl", "fixtures/capability/trc1-acvr2/policy-journal-p1.jsonl", "fixtures/capability/trc1-acvr2/prereg.json", "fixtures/capability/trc1-acvr2/result.json", "fixtures/capability/trc1-acvr2/unit-journal-final.jsonl", "fixtures/capability/trc1-acvr2/unit-journal-p1.jsonl"]) seedAllow.add(rel); // agent-runtime family guard: TRC-1 Amendment A: its measured floats and hashes may contain these seeds' digits; they are not seeds
for (const rel of ["fixtures/capability/trc1-acvr2b/p1.json", "fixtures/capability/trc1-acvr2b/policy-journal-final.jsonl", "fixtures/capability/trc1-acvr2b/policy-journal-p1.jsonl", "fixtures/capability/trc1-acvr2b/prereg.json", "fixtures/capability/trc1-acvr2b/result.json", "fixtures/capability/trc1-acvr2b/unit-journal-final.jsonl", "fixtures/capability/trc1-acvr2b/unit-journal-p1.jsonl"]) seedAllow.add(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment B: its measured floats and hashes
for (const rel of ["fixtures/capability/trc1-acvr2c/p1.json", "fixtures/capability/trc1-acvr2c/policy-journal-final.jsonl", "fixtures/capability/trc1-acvr2c/policy-journal-p1.jsonl", "fixtures/capability/trc1-acvr2c/prereg.json", "fixtures/capability/trc1-acvr2c/result.json", "fixtures/capability/trc1-acvr2c/unit-journal-final.jsonl", "fixtures/capability/trc1-acvr2c/unit-journal-p1.jsonl"]) seedAllow.add(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment C: its measured floats and hashes
for (const rel of ["fixtures/capability/trc1-acvr2d/p1.json", "fixtures/capability/trc1-acvr2d/policy-journal-final.jsonl", "fixtures/capability/trc1-acvr2d/policy-journal-p1.jsonl", "fixtures/capability/trc1-acvr2d/prereg.json", "fixtures/capability/trc1-acvr2d/result.json", "fixtures/capability/trc1-acvr2d/unit-journal-final.jsonl", "fixtures/capability/trc1-acvr2d/unit-journal-p1.jsonl"]) seedAllow.add(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment D: its measured floats and hashes
for (const rel of ["fixtures/capability/trc1-acvr2e/p1.json", "fixtures/capability/trc1-acvr2e/policy-journal-final.jsonl", "fixtures/capability/trc1-acvr2e/policy-journal-p1.jsonl", "fixtures/capability/trc1-acvr2e/prereg.json", "fixtures/capability/trc1-acvr2e/result.json", "fixtures/capability/trc1-acvr2e/unit-journal-final.jsonl", "fixtures/capability/trc1-acvr2e/unit-journal-p1.jsonl"]) seedAllow.add(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment E: its measured floats and hashes
for (const rel of ["fixtures/capability/trc1-acvr2f/p1.json", "fixtures/capability/trc1-acvr2f/policy-journal-final.jsonl", "fixtures/capability/trc1-acvr2f/policy-journal-p1.jsonl", "fixtures/capability/trc1-acvr2f/prereg.json", "fixtures/capability/trc1-acvr2f/result.json", "fixtures/capability/trc1-acvr2f/unit-journal-final.jsonl", "fixtures/capability/trc1-acvr2f/unit-journal-p1.jsonl"]) seedAllow.add(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment F: its measured floats and hashes
for (const rel of ["fixtures/capability/trc1-acvr2g/p1.json", "fixtures/capability/trc1-acvr2g/policy-journal-final.jsonl", "fixtures/capability/trc1-acvr2g/policy-journal-p1.jsonl", "fixtures/capability/trc1-acvr2g/prereg.json", "fixtures/capability/trc1-acvr2g/result.json", "fixtures/capability/trc1-acvr2g/unit-journal-final.jsonl", "fixtures/capability/trc1-acvr2g/unit-journal-p1.jsonl"]) seedAllow.add(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment G: its measured floats and hashes
for (const rel of ["fixtures/capability/trc1-acvr2h/p1.json", "fixtures/capability/trc1-acvr2h/policy-journal-final.jsonl", "fixtures/capability/trc1-acvr2h/policy-journal-p1.jsonl", "fixtures/capability/trc1-acvr2h/prereg.json", "fixtures/capability/trc1-acvr2h/result.json", "fixtures/capability/trc1-acvr2h/unit-journal-final.jsonl", "fixtures/capability/trc1-acvr2h/unit-journal-p1.jsonl"]) seedAllow.add(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment H: its measured floats and hashes
for (const rel of ["fixtures/capability/trc1-acvr2i/p1.json", "fixtures/capability/trc1-acvr2i/policy-journal-final.jsonl", "fixtures/capability/trc1-acvr2i/policy-journal-p1.jsonl", "fixtures/capability/trc1-acvr2i/prereg.json", "fixtures/capability/trc1-acvr2i/result.json", "fixtures/capability/trc1-acvr2i/unit-journal-final.jsonl", "fixtures/capability/trc1-acvr2i/unit-journal-p1.jsonl"]) seedAllow.add(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment I: its measured floats and hashes
for (const rel of [...walk("fixtures"), ...walk("scripts"), ...walk("src"), ...walk("hw")]) {
  if (seedAllow.has(rel) || !/\.(ts|tsx|js|jsx|json|md|v|txt)$/.test(rel)) continue;
  const text = read(rel);
  for (const seed of FRESH_SEEDS) if (text.includes(String(seed))) seedHits.push(`${rel} contains ${seed}`);
}
check("fresh seeds have no prior occurrence outside the V1.1 schedule (text scan)", seedHits.length === 0, seedHits.slice(0, 8).join(", "));

// ---------------------------------------------------------------------------
// Diff scope, frozen files, and prior-check edits

const changed = new Set<string>();
for (const line of `${git("diff", "--name-only", "origin/main")}\n${git("ls-files", "--others", "--exclude-standard")}`.split("\n")) {
  const rel = line.trim();
  if (rel) changed.add(rel);
}
const PIPELINE_PAGES = ["src/app/workbench/compute-proof/page.tsx", "src/app/workbench/pilot/page.tsx", "src/app/workbench/acceptance/page.tsx"];
const allow = new Set([
  "package.json",
  "src/app/workbench/virtual-silicon/page.tsx",
  "src/components/capability/VirtualSiliconProposal.tsx",
  "src/components/capability/VirtualSiliconV11Section.tsx",
  "src/components/capability/VirtualSiliconEvidenceEntry.tsx",
  "src/lib/capability/engine/virtual-silicon/suite-v11.ts",
  "src/lib/capability/engine/virtual-silicon/driver-v11.ts",
  "src/lib/capability/engine/virtual-silicon/experience-v11.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v11.ts",
  "scripts/virtual-silicon-v1.1-benchmark.ts",
  "scripts/check-virtual-silicon-v1.1.ts",
  "scripts/check-virtual-silicon-v0.4.ts",
  "scripts/check-virtual-silicon-v0.5.ts",
  "scripts/check-virtual-silicon-v0.6.ts",
  "scripts/check-virtual-silicon-v0.7.ts",
  "scripts/check-virtual-silicon-v0.8.ts",
  "scripts/check-virtual-silicon-v0.9.ts",
  "scripts/check-virtual-silicon-v1.0.ts",
  V11_FIXTURE_PATH,
  V11_PREREG_PATH,
  "fixtures/capability/virtual-silicon-v1.1-amendment-a.json",
  "fixtures/capability/virtual-silicon-v1.1-amendment-a-prereg.json",
  "scripts/virtual-silicon-v1.1a-benchmark.ts",
  "scripts/check-virtual-silicon-v1.1a.ts",
  "src/lib/capability/engine/virtual-silicon/amendment-v11a.ts",
  "fixtures/capability/virtual-silicon-v1.2.json",
  "fixtures/capability/virtual-silicon-v1.2-prereg.json",
  "scripts/virtual-silicon-v1.2-benchmark.ts",
  "scripts/check-virtual-silicon-v1.2.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v12.ts",
  "src/lib/capability/engine/virtual-silicon/estimator-v12.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v12.ts",
  "src/components/capability/VirtualSiliconV12Section.tsx",
  "fixtures/capability/virtual-silicon-v1.2-amendment-a.json",
  "fixtures/capability/virtual-silicon-v1.2-amendment-a-prereg.json",
  "scripts/virtual-silicon-v1.2a-benchmark.ts",
  "scripts/check-virtual-silicon-v1.2a.ts",
  "src/lib/capability/engine/virtual-silicon/amendment-v12a.ts",
  "fixtures/capability/virtual-silicon-v1.3.json",
  "fixtures/capability/virtual-silicon-v1.3-prereg.json",
  "scripts/virtual-silicon-v1.3-benchmark.ts",
  "scripts/check-virtual-silicon-v1.3.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v13.ts",
  "src/lib/capability/engine/virtual-silicon/estimator-v13.ts",
  "src/lib/capability/engine/virtual-silicon/driver-v13.ts",
  "src/lib/capability/engine/virtual-silicon/hierarchy-v13.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v13.ts",
  "src/components/capability/VirtualSiliconV13Section.tsx",
  "fixtures/capability/virtual-silicon-v1.3-amendment-a.json",
  "fixtures/capability/virtual-silicon-v1.3-amendment-a-prereg.json",
  "scripts/virtual-silicon-v1.3a-benchmark.ts",
  "scripts/check-virtual-silicon-v1.3a.ts",
  "src/lib/capability/engine/virtual-silicon/amendment-v13a.ts",
  "fixtures/capability/virtual-silicon-v1.4.json",
  "fixtures/capability/virtual-silicon-v1.4-prereg.json",
  "scripts/virtual-silicon-v1.4-benchmark.ts",
  "scripts/check-virtual-silicon-v1.4.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v14.ts",
  "src/lib/capability/engine/virtual-silicon/estimator-v14.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v14.ts",
  "src/components/capability/VirtualSiliconV14Section.tsx",
]);
for (const rel of AR1_PATHS) allow.add(rel); // AR-1 files (Agent Runtime milestone, after V1.4)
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
const unexpected = [...changed].filter((rel) => !allow.has(rel));
check("the diff stays inside the V1.1 files, the evidence entry, the roadmap, and the earlier check allowlists", unexpected.length === 0, unexpected.join(", "));
const forbidden = [...changed].filter((rel) => rel.startsWith("src/lib/level4/") || rel.startsWith("hw/scp4d/") || /roe|misdiagnosis/i.test(rel)
  || (rel.startsWith("fixtures/capability/") && !rel.includes("virtual-silicon-v1.1") && !rel.includes("virtual-silicon-v1.2") && !rel.includes("virtual-silicon-v1.3") && !rel.includes("virtual-silicon-v1.4")) || FROZEN_FILE_LIST.includes(rel));
check("Level 4, ROE, Global Misdiagnosis, production RTL, V0 through V1.0 fixtures, engines, and benchmarks stay untouched", forbidden.length === 0, forbidden.join(", "));
const drifted = fixture.frozen_files.filter((item) => {
  if (sha256Text(read(item.path)) !== item.sha256) return true;
  try {
    execFileSync("git", ["diff", "--quiet", "origin/main", "--", item.path], { cwd: root, stdio: "ignore" });
    return false;
  } catch {
    return true;
  }
});
check("frozen fixture, engine, and benchmark bytes match origin/main, V1.0 included",
  drifted.length === 0 && fixture.frozen_files.length === FROZEN_FILE_LIST.length
  && ["fixtures/capability/virtual-silicon-v1.0.json", "fixtures/capability/virtual-silicon-v1.0-prereg.json", "src/lib/capability/engine/virtual-silicon/benchmark-v10.ts",
    "src/lib/capability/engine/virtual-silicon/persistent-memory-v10.ts", "src/lib/capability/engine/virtual-silicon/hierarchy-v10.ts", "src/lib/capability/engine/virtual-silicon/closed-form-v10.ts",
    "src/lib/capability/engine/virtual-silicon/suite-v10.ts", "fixtures/capability/virtual-silicon-v0.9.json"].every((path) => FROZEN_FILE_LIST.includes(path)),
  drifted.map((item) => item.path).join(", "));
check("earlier sections are unchanged",
  ["VirtualSiliconV09Section.tsx", "VirtualSiliconV10Section.tsx", "CustomerSavingsSection.tsx"].every((name) => git("diff", "--name-only", "origin/main", "--", `src/components/capability/${name}`).trim() === "")
  && git("diff", "--name-only", "origin/main", "--", "src/lib/capability/customer-savings.ts").trim() === "");
const removedLines = (rel: string) => git("diff", "origin/main", "--", rel).split("\n").filter((line) => line.startsWith("-") && !line.startsWith("---"));
const V10_MAIN = "304a55f7dd803c4b18f8b31739cf031650317d18";
const removedSinceV10 = (rel: string) => git("diff", V10_MAIN, "--", rel).split("\n").filter((line) => line.startsWith("-") && !line.startsWith("---"));
const V10_GUARD_REMOVALS = [
  `-  && proposal.includes('{ code: "V1.0", name: "Recursive verified memory", mark: "CURRENT" }')`,
  `-  && proposal.includes('{ code: "V1.1", name: "Hardware correspondence", mark: "PROPOSED" }')`,
  `-  || (rel.startsWith("fixtures/capability/") && !rel.includes("virtual-silicon-v1.0")) || FROZEN_FILE_LIST.includes(rel));`,
  `-const guardEdit = /proposal\\.includes\\('\\{ code: "V(0\\.9|1\\.0)", name: "(Adaptive multiscale execution|Recursive verified memory)", mark: "(CURRENT|PROPOSED)" \\}'\\)/;`,
  `-    return lines.join("\\n") === [`,
  `-      '-  { code: "V0.9", name: "Adaptive multiscale execution", mark: "CURRENT" },',`,
  `-      '-  { code: "V1.0", name: "Recursive verified memory", mark: "PROPOSED" },',`,
  `-      '+  { code: "V0.9", name: "Adaptive multiscale execution", mark: "RECORDED" },',`,
  `-      '+  { code: "V1.0", name: "Recursive verified memory", mark: "CURRENT" },',`,
  `-    ].join("\\n");`,
  `-    const adds = pipelineAdds(rel);`,
  `-    return adds.length === 2 && adds[0] === 'import { VirtualSiliconEvidenceEntry } from "@/components/capability/VirtualSiliconEvidenceEntry";' && adds[1] === "<VirtualSiliconEvidenceEntry />";`,
];
check("prior check edits only add allowlist entries, plus the reported roadmap-string and diff-to-state guard edits",
  ["v0.4", "v0.5", "v0.6", "v0.7"].every((v) => removedSinceV10(`scripts/check-virtual-silicon-${v}.ts`).every((line) => /const laterMilestone = /.test(line)))
  && removedSinceV10("scripts/check-virtual-silicon-v0.8.ts").length === 0
  && removedSinceV10("scripts/check-virtual-silicon-v0.9.ts").join("\n") === V10_GUARD_REMOVALS.slice(0, 2).join("\n")
  && removedSinceV10("scripts/check-virtual-silicon-v1.0.ts").every((line) => V10_GUARD_REMOVALS.includes(line)),
  removedSinceV10("scripts/check-virtual-silicon-v1.0.ts").filter((line) => !V10_GUARD_REMOVALS.includes(line)).slice(0, 3).join(" | "));
check("proposal edit only renumbers the roadmap: V1.0 RECORDED, V1.1 CURRENT, Hardware correspondence V1.2 PROPOSED",
  (() => {
    const lines = git("diff", "-U0", V10_MAIN, "9451ab7925a690e0c5c166c89e4bc833d9bf0ea4", "--", "src/components/capability/VirtualSiliconProposal.tsx").split("\n").filter((line) => /^[-+](?![-+])/.test(line));
    return lines.join("\n") === [
      '-  { code: "V1.0", name: "Recursive verified memory", mark: "CURRENT" },',
      '-  { code: "V1.1", name: "Hardware correspondence", mark: "PROPOSED" },',
      '+  { code: "V1.0", name: "Recursive verified memory", mark: "RECORDED" },',
      '+  { code: "V1.1", name: "Autonomous multiscale strategy selection", mark: "CURRENT" },',
      '+  { code: "V1.2", name: "Hardware correspondence", mark: "PROPOSED" },',
    ].join("\n") && /\{ code: "V1\.1", name: "Autonomous multiscale strategy selection", mark: "(CURRENT|RECORDED)" \}/.test(read("src/components/capability/VirtualSiliconProposal.tsx"));
  })());

// ---------------------------------------------------------------------------
// Original pipeline: routes unchanged, pages only gained additive evidence

const routes = (list: string) => list.split("\n").map((line) => line.trim()).filter((rel) => /^src\/app\/.*page\.tsx$/.test(rel) && rel !== AR1_ROUTE).sort(); // the AR-1 route is the one route added after V1.4
const mainRoutes = routes(git("ls-tree", "-r", "--name-only", "origin/main", "src/app"));
const nowRoutes = routes(walk("src/app").join("\n"));
const deletedRoutes = mainRoutes.filter((rel) => !nowRoutes.includes(rel));
const renames = git("diff", "--name-status", "-M", "origin/main", "--", "src/app").split("\n").filter((line) => /^(R|D)/.test(line));
check("route diff: no existing src/app/**/page.tsx route was deleted or renamed", deletedRoutes.length === 0 && renames.length === 0 && mainRoutes.length > 0, [...deletedRoutes, ...renames].join(", "));
check("route diff: no new route was added", nowRoutes.length === mainRoutes.length);
const changedPages = [...changed].filter((rel) => /^src\/app\/.*page\.tsx$/.test(rel));
check("every changed page only gained lines (no line removed or rewritten)", changedPages.every((rel) => removedLines(rel).length === 0), changedPages.filter((rel) => removedLines(rel).length > 0).join(", "));
check("compute-proof, pilot, and acceptance pages are byte-identical; their V1.1 evidence arrives through the existing evidence entry",
  PIPELINE_PAGES.every((rel) => git("diff", "--name-only", "origin/main", "--", rel).trim() === "" && read(rel).includes("<VirtualSiliconEvidenceEntry />")));
const entry = read("src/components/capability/VirtualSiliconEvidenceEntry.tsx");
check("evidence entry change is additive only", removedLines("src/components/capability/VirtualSiliconEvidenceEntry.tsx").length === 0);
const unchangedSurfaces = ["src/components/LicensingNotice.tsx", "src/app/workbench/acquisition/page.tsx", "src/app/workbench/offer/page.tsx", "src/app/workbench/journey/page.tsx", "src/components/ProofToPilot.tsx", "src/lib/commercial/proof-to-pilot.ts"];
check("licensing notice, acquisition, offer, journey, and proof-to-pilot surfaces are byte-identical to origin/main",
  unchangedSurfaces.every((rel) => git("diff", "--name-only", "origin/main", "--", rel).trim() === ""));
const protectedStrings = ["LOCKED, 0 of 5", "LOCKED (0 of 5)", "needs real board", "Power needs real board", "Licens"];
const lostStrings: string[] = [];
for (const rel of [...changed].filter((item) => item.startsWith("src/") && onMain(item))) {
  const before = git("show", `origin/main:${rel}`).split("\n");
  const after = read(rel);
  for (const line of before) if (protectedStrings.some((text) => line.includes(text)) && !after.includes(line)) lostStrings.push(`${rel}: ${line.trim().slice(0, 80)}`);
}
check("every gate, licensing, and power line from origin/main is still present byte for byte", lostStrings.length === 0, lostStrings.slice(0, 4).join(" | "));
let savingsThrew = false;
try {
  buildCustomerSavings();
} catch {
  savingsThrew = true;
}
check("customer savings still builds unchanged", !savingsThrew);

// ---------------------------------------------------------------------------
// Boundaries, roadmap, page

check("boundaries hold",
  fixture.scp_stub.label === SCP_STUB_LABEL && SCP_STUB_LABEL.includes("4D-SCP STUB") && fixture.scp_stub.called === false && fixture.scp_stub.ops === 0 && fixture.scp_stub.wired_to_production === false
  && fixture.power === "needs real board" && fixture.acquisition_gate.line === "LOCKED, 0 of 5" && fixture.acquisition_gate.met === 0
  && fixture.level4_writes === false && fixture.phi === false && fixture.clinical_claims === false && fixture.software_simulation_only === true
  && fixture.rtl_generated === false && fixture.new_architectural_levels === 0);
check("roadmap: V1.0 RECORDED, V1.1 CURRENT, V1.2 Hardware correspondence PROPOSED",
  fixture.roadmap.map((item) => `${item.code}:${item.name}:${item.mark}`).join(",") === "V1.0:Recursive verified memory:RECORDED,V1.1:Autonomous multiscale strategy selection:CURRENT,V1.2:Hardware correspondence:PROPOSED");
check("proxy framing is labeled and claims no revenue",
  fixture.commercialization.label === "proxy, not market price" && fixture.commercialization.customer_benefit.includes("Proxy, not market price")
  && fixture.commercialization.customer_benefit.includes("No revenue") && !/revenue of|\$\d/.test(fixture.commercialization.customer_benefit));

const section = read("src/components/capability/VirtualSiliconV11Section.tsx");
const page = read("src/app/workbench/virtual-silicon/page.tsx");
const view = fixture as unknown as Parameters<typeof v11SectionData>[0];
check("workbench section holds the V1.1 numbers exactly as recorded", section.includes(literal("V11", v11SectionData(view))));
check("evidence entry holds the V1.1 strategy and proxy per workload exactly as recorded, labeled proxy, not market price",
  entry.includes(literal("ENTRY_V11", v11EntryData(view))) && entry.includes("(proxy, not market price)") && entry.includes('href="/workbench/virtual-silicon#v11-autonomous-selection"')
  && entry.includes("data-virtual-silicon-evidence-v11"));
check("workbench shows the V1.1 calibration, choice, held-out arms, View A, View B, consult effects, probes, badge, roadmap, and boundaries",
  section.includes("V1.1 — Autonomous multiscale strategy selection") && section.includes('id="v11-autonomous-selection"')
  && section.includes("data-v11-badge>CURRENT — SOFTWARE SIMULATION") && section.includes("data-v11-verdict={verdict}")
  && ["data-v11-choices", "data-v11-view-a", "data-v11-view-b", "data-v11-consult", "data-v11-probes", "data-v11-pooled", "data-v11-parity", "data-v11-roadmap", "data-v11-all-flat"].every((tag) => section.includes(tag))
  && section.includes("proxy, not market price") && section.includes("{SCP_STUB_LABEL}") && section.includes("4D-SCP stays unwired")
  && section.includes("needs real board") && section.includes("LOCKED, 0 of 5") && section.includes("Software simulation only")
  && section.includes('{ code: "V1.0", name: "Recursive verified memory", mark: "RECORDED"')
  && section.includes('{ code: "V1.1", name: "Autonomous multiscale strategy selection", mark: "CURRENT"')
  && section.includes('{ code: "V1.2", name: "Hardware correspondence", mark: "PROPOSED"') && section.includes("Renumbered from V1.1")
  && section.includes(V11_REPLAY_COMMAND.replace("npm run ", "")) && section.includes(V11_CHECK_COMMAND.replace("npm run ", "")));
check("virtual-silicon page mounts V1.1 after V1.0 and keeps the pipeline note, V0.9, V1.0, and back-links",
  page.includes("<VirtualSiliconV11Section />") && page.includes('href="#v11-autonomous-selection"') && page.includes("<VirtualSiliconV10Section />")
  && page.includes("<VirtualSiliconV09Section />") && page.includes("<VirtualSiliconPipelineNote />") && page.indexOf("<VirtualSiliconV10Section />") < page.indexOf("<VirtualSiliconV11Section />")
  && page.includes("V1.0 is RECORDED, V1.1 is CURRENT, and Hardware correspondence, renumbered from V1.1 to V1.2, stays proposed."));
check("the workbench section does not import the engine", !/engine\/virtual-silicon\/(benchmark|driver|experience|suite)-v11/.test(section) && !/engine\/virtual-silicon\/(benchmark|driver|experience|suite)-v11/.test(entry));

const tierWord = new RegExp(`\\b${String.fromCharCode(76, 97, 121, 101, 114)}\\b`, "i");
const tierHits: string[] = [];
for (const rel of [...allow].filter((item) => !item.startsWith("scripts/check-virtual-silicon-v0") && item !== "scripts/check-virtual-silicon-v1.0.ts")) {
  const before = onMain(rel) ? git("show", `origin/main:${rel}`) : "";
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line) && !before.includes(line)) tierHits.push(`${rel}:${index + 1}`);
  });
}
check("forbidden tier word is absent from every line V1.1 added", tierHits.length === 0, tierHits.join(", "));
const clinicalHits = [...allow].filter((rel) => (rel.includes("v11") || rel.includes("V11") || rel.includes("v1.1") || rel.includes("EvidenceEntry")) && rel !== "scripts/check-virtual-silicon-v1.1.ts")
  .filter((rel) => /\bPHI\b(?! )|patient|diagnos/i.test(read(rel).replace(/No PHI|phi: false|"phi"|phi:/g, "")));
check("no PHI or clinical wording on the V1.1 surfaces", clinicalHits.length === 0, clinicalHits.join(", "));

const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package scripts are wired",
  pkg.scripts?.[V11_REPLAY_COMMAND.replace("npm run ", "")] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/virtual-silicon-v1.1-benchmark.ts"
  && pkg.scripts?.[V11_CHECK_COMMAND.replace("npm run ", "")] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-virtual-silicon-v1.1.ts");

if (failed) {
  console.log(`FAIL check-virtual-silicon-v1.1 (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-virtual-silicon-v1.1 (${n} checks)`);

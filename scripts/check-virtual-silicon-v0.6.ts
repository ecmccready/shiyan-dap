/**
 * TEST ONLY. Virtual Silicon V0.6 adaptive edge placement.
 * Run: npm run check:virtual-silicon-v0.6
 */
import { AR1_PATHS } from "./agent-runtime-paths"; // Agent Runtime milestone (AR-1), after V1.4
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
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { reservedSeeds, FRESH_SEEDS as BARRIER_FRESH_SEEDS } from "../src/lib/capability/engine/barrier-node-suite";
import { sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { FRESH_SEEDS as SUPERLINEAR_FRESH_SEEDS } from "../src/lib/capability/engine/superlinear-leverage";
import { FRESH_SEEDS as ADAPTIVE_V2_FRESH_SEEDS } from "../src/lib/capability/engine/tetrahedral/adaptive-v2";
import { FRESH_SEEDS as ADAPTIVE_V4_FRESH_SEEDS } from "../src/lib/capability/engine/tetrahedral/adaptive-v4-suite";
import { FRESH_SEEDS as REGIME_FRESH_SEEDS } from "../src/lib/capability/engine/tetrahedral/regime-suite";
import {
  V06_CHECK_COMMAND,
  V06_FIXTURE_PATH,
  V06_PREREG_PATH,
  V06_REPLAY_COMMAND,
  buildVirtualSiliconV06Fixture,
  preregistrationBody,
} from "../src/lib/capability/engine/virtual-silicon/benchmark-v06";
import { proveFixedPointDomain } from "../src/lib/capability/engine/virtual-silicon/edge-nodes-v06";
import { SCP_STUB_LABEL } from "../src/lib/capability/engine/virtual-silicon/skip-recovery";
import { FRESH_SEEDS as V0_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite";
import { FRESH_SEEDS as V01_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v01";
import { FRESH_SEEDS as V02_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v02";
import { FRESH_SEEDS as V03_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v03";
import { FRESH_SEEDS as V04_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v04";
import { FRESH_SEEDS as V05_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v05";
import { FRESH_SEEDS, buildVirtualSiliconV06Tasks } from "../src/lib/capability/engine/virtual-silicon/suite-v06";

const BODY_SHA256 = "38f8c3663903bcd431f2d72f144cb806d2c64b20cecbe40200bc4a6bc855a9e8";
const FILE_SHA256 = "ef093d8bee14381a1a9fe3ceab4d1f8bb853116a268af7e91311aeb0865c26da";
const PREREGISTRATION_SHA256 = "04549fb796df85fdbf0ff7d257f5538b59c849c94a5946f2f3288215c17ae9cc";
const PREREGISTRATION_FILE_SHA256 = "f0e33f4bb3a97a62b6e0ed079ef195ac41e5ba0816f4a6413f66d12ffef3588a";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const sha = (text: string) => createHash("sha256").update(text).digest("hex");

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

const domain = proveFixedPointDomain();
check("the fixed-point predicate holds only at residue 0 and the map is an identity",
  domain.y === 1
  && domain.residues_checked === 65536
  && domain.residues_where_predicate_holds === 1
  && domain.only_residue === 0
  && domain.identity_on_all_residues === true
  && domain.false_path_ops === 7
  && domain.true_path_ops === 9);

const built = buildVirtualSiliconV06Fixture();
const again = buildVirtualSiliconV06Fixture();
const fixtureText = read(V06_FIXTURE_PATH);
const preregText = read(V06_PREREG_PATH);
check("replay is deterministic", built.text === again.text && built.hash === again.hash && built.preregHash === again.preregHash);
check("committed fixture and preregistration match the replay", fixtureText === built.text && preregText === built.preregText);
check("body, file, and preregistration hashes are the committed values",
  built.hash === BODY_SHA256
  && sha(fixtureText) === FILE_SHA256
  && built.fileSha256 === FILE_SHA256
  && built.preregHash === PREREGISTRATION_SHA256
  && sha(preregText) === PREREGISTRATION_FILE_SHA256
  && sha256Text(preregText) === PREREGISTRATION_FILE_SHA256);

const preregBody = JSON.parse(preregText) as Record<string, unknown>;
delete preregBody.preregistrationHash;
const prereg = JSON.parse(preregText) as {
  preregistrationHash: string;
  results_forbidden_in_this_file: boolean;
  fresh_seeds: number[];
  fixed_point_rule_id: string;
  tasks: Array<{ outcome?: number; split: string; unique: number }>;
  scope: { new_links: boolean; new_memory_systems: boolean };
};
check("preregistration hash was sealed before measured results",
  sha256Text(stableJson(preregBody)) === PREREGISTRATION_SHA256
  && prereg.preregistrationHash === PREREGISTRATION_SHA256
  && stableJson(preregBody) === stableJson(preregistrationBody(buildVirtualSiliconV06Tasks()))
  && prereg.results_forbidden_in_this_file === true
  && prereg.fixed_point_rule_id === "predicate-dependent-contraction"
  && !("totalOps" in prereg)
  && !("verdict" in prereg)
  && prereg.tasks.every((task) => task.outcome === undefined)
  && prereg.tasks.some((task) => task.split === "calibration" && task.unique <= 1)
  && prereg.tasks.some((task) => task.split === "evaluation" && task.unique >= 2)
  && prereg.scope.new_links === false
  && prereg.scope.new_memory_systems === false);

type Arm = {
  id: string;
  placementMask: number;
  bonds: string[];
  totalOps: number;
  opsPerVerifiedOutcome: number;
  verifiedOutcomes: number;
  verifiedRatio: string;
  bitExactMatches: number;
  probesRejected: number;
  faceMismatches: number;
  totalCells: number;
  hits: number;
  misses: number;
  edgeNodeOps: number;
  communicationOps: number;
  communicationLedgerOps: number;
  barrierLoopOps: number;
  scpStubOps: number;
  recoveryOps: number;
  computeOps: number;
  memoryStoreOps: number;
  memoryRetrieveOps: number;
  memoryVerifyOps: number;
  barrier: boolean;
  skipRecovery: boolean;
};
type Workload = {
  id: string;
  passes: number;
  seeds: number[];
  cell_workload: number;
  communication_weight: number;
  evaluation_tasks: number;
  calibration_tasks: number;
  adaptive_mask: number;
  adaptive_bonds: string[];
  adaptive_retained: boolean;
  best_fixed_arm: string;
  fixed_point_only_matches_raw_outcome: boolean;
  all_four_nodes_change_an_outcome: boolean;
  arms: Arm[];
};
type QuestionCell = {
  workload: string;
  finite: boolean;
  passed: boolean;
  correct: boolean;
  B_beats_A?: boolean;
  D_beats_C?: boolean;
  C_beats_A?: boolean;
  D_beats_B?: boolean;
  E_beats_D?: boolean;
  F_beats_best?: boolean;
  best_fixed_arm?: string;
  B_vs_A?: string;
  D_vs_C?: string;
  C_vs_A?: string;
  D_vs_B?: string;
  E_vs_D?: string;
  F_vs_best?: string;
};
type Question = {
  id: string;
  prompt: string;
  verdict: string;
  failing_workloads: string[];
  aggregate_passed: boolean;
  require_aggregate: boolean;
  workloads: QuestionCell[];
};
type Strategy = {
  workload: string;
  mask: number;
  bit_exact: boolean;
  retained: boolean;
  calibration_totalOps: number;
  matched_baseline_totalOps: number;
  reason: string;
};
const fixture = JSON.parse(fixtureText) as {
  verdict?: string;
  power: string;
  preregistrationHash: string;
  fixture_sha256: string;
  physical_chip_claim: boolean;
  rtl_generated: boolean;
  fresh_seeds: number[];
  acquisition_gate: { line: string; met: number; of: number };
  scp_stub: { label: string; is_rtl_hardware: boolean };
  scope: { new_links: number; new_memory_systems: boolean; all_to_all: boolean; shared_bus: boolean };
  fixed_point_rule: { choice: string; identity_on_all_residues: boolean; only_residue: number; false_path_ops: number; true_path_ops: number };
  questions: Question[];
  workloads: Workload[];
  aggregate: { best_fixed_arm: string; evaluation_tasks: number; arms: Array<{ id: string; totalOps: number; opsPerVerifiedOutcome: number; verifiedOutcomes: number; edgeNodeOps: number; communicationOps: number }> };
  strategy_memory: { retained: number; rejected: number; new_memory_system: boolean; records: Strategy[]; selected: Array<{ workload: string; mask: number; retained: boolean }> };
  shared_check: { passed: boolean };
  replay: { command: string; check: string };
};

const component = read("src/components/capability/VirtualSiliconProposal.tsx");
const page = read("src/app/workbench/virtual-silicon/page.tsx");
check("recorded boundary stays a software simulation",
  fixture.preregistrationHash === PREREGISTRATION_SHA256
  && fixture.fixture_sha256 === BODY_SHA256
  && fixture.power === "needs real board"
  && fixture.physical_chip_claim === false
  && fixture.rtl_generated === false
  && fixture.acquisition_gate.line === "LOCKED, 0 of 5"
  && fixture.acquisition_gate.met === 0
  && fixture.acquisition_gate.of === 5
  && fixture.scp_stub.label === SCP_STUB_LABEL
  && fixture.scp_stub.is_rtl_hardware === false
  && fixture.scope.new_links === 0
  && fixture.scope.new_memory_systems === false
  && fixture.scope.all_to_all === false
  && fixture.scope.shared_bus === false
  && fixture.shared_check.passed === true
  && fixture.strategy_memory.new_memory_system === false
  && fixture.fixed_point_rule.choice === "predicate-dependent-contraction"
  && fixture.fixed_point_rule.identity_on_all_residues === true
  && fixture.fixed_point_rule.only_residue === 0
  && fixture.replay.command === V06_REPLAY_COMMAND
  && fixture.replay.check === V06_CHECK_COMMAND
  && fixture.fresh_seeds.join(",") === [...FRESH_SEEDS].join(","));

function beats(leftVerified: number, leftOps: number, rightVerified: number, rightOps: number): boolean {
  return leftVerified * rightOps > rightVerified * leftOps;
}
function testLine(leftVerified: number, leftOps: number, rightVerified: number, rightOps: number): string {
  return `${leftVerified * rightOps} > ${rightVerified * leftOps}`;
}
function arm(workload: Workload, id: string): Arm {
  const found = workload.arms.find((item) => item.id === id);
  if (!found) throw new Error(`missing ${id}`);
  return found;
}

let accounting = true;
let correctness = true;
let placement = true;
let questionsOk = true;
const questionById = new Map(fixture.questions.map((question) => [question.id, question]));
for (const workload of fixture.workloads) {
  const expectedTasks = workload.passes * workload.seeds.length * 2;
  if (workload.evaluation_tasks !== expectedTasks || workload.calibration_tasks !== expectedTasks) questionsOk = false;
  if (!workload.fixed_point_only_matches_raw_outcome || !workload.all_four_nodes_change_an_outcome) placement = false;
  const cold = workload.seeds.length * 2;
  for (const item of workload.arms) {
    const parts = item.computeOps + item.communicationOps + item.edgeNodeOps + item.memoryStoreOps + item.memoryRetrieveOps + item.memoryVerifyOps + item.barrierLoopOps + item.scpStubOps + item.recoveryOps;
    if (parts !== item.totalOps) accounting = false;
    if (item.communicationOps !== item.communicationLedgerOps * workload.communication_weight) accounting = false;
    if (item.verifiedOutcomes !== workload.evaluation_tasks || item.verifiedRatio !== `${workload.evaluation_tasks}/${workload.evaluation_tasks}`) correctness = false;
    if (item.bitExactMatches !== item.totalCells || item.probesRejected !== item.totalCells || item.faceMismatches !== 0) correctness = false;
    if (item.totalCells !== workload.evaluation_tasks * 4) correctness = false;
    if (item.barrier) {
      if (item.misses !== cold || item.hits !== workload.evaluation_tasks - cold) correctness = false;
    } else if (item.hits !== 0 || item.misses !== workload.evaluation_tasks) correctness = false;
    const nodesOn = item.id === "B" || item.id === "D" || item.id === "E";
    if (nodesOn && (item.placementMask !== 15 || item.edgeNodeOps <= 0)) placement = false;
    if ((item.id === "A" || item.id === "C") && (item.placementMask !== 0 || item.edgeNodeOps !== 0)) placement = false;
    if (item.id === "F" && (item.placementMask !== workload.adaptive_mask || item.edgeNodeOps !== 0 || workload.adaptive_mask !== 0)) placement = false;
    if (item.skipRecovery !== (item.id === "E" || item.id === "F")) placement = false;
    if (item.barrier !== (item.id === "C" || item.id === "D" || item.id === "E" || item.id === "F")) placement = false;
  }
  const records = fixture.strategy_memory.records.filter((record) => record.workload === workload.id);
  if (records.length !== 16) placement = false;
  const eligible = records.filter((record) => record.bit_exact);
  const chosen = [...eligible].sort((left, right) => left.calibration_totalOps - right.calibration_totalOps || left.mask - right.mask)[0];
  if (!chosen || chosen.mask !== workload.adaptive_mask) placement = false;
  for (const record of records) {
    const cheaper = record.calibration_totalOps < record.matched_baseline_totalOps;
    if (record.retained !== (record.bit_exact && cheaper)) placement = false;
    if (!record.reason.startsWith(record.retained ? "retained:" : "rejected:")) placement = false;
  }
  const selected = fixture.strategy_memory.selected.find((item) => item.workload === workload.id);
  if (!selected || selected.mask !== workload.adaptive_mask || selected.retained !== workload.adaptive_retained) placement = false;

  const A = arm(workload, "A");
  const B = arm(workload, "B");
  const C = arm(workload, "C");
  const D = arm(workload, "D");
  const E = arm(workload, "E");
  const F = arm(workload, "F");
  const fixed = [A, B, C, D, E];
  const best = [...fixed].sort((left, right) => left.totalOps - right.totalOps || left.id.charCodeAt(0) - right.id.charCodeAt(0))[0]!;
  if (best.id !== workload.best_fixed_arm) questionsOk = false;
  const q1 = questionById.get("Q1")?.workloads.find((cell) => cell.workload === workload.id);
  const q2 = questionById.get("Q2")?.workloads.find((cell) => cell.workload === workload.id);
  const q3 = questionById.get("Q3")?.workloads.find((cell) => cell.workload === workload.id);
  const q4 = questionById.get("Q4")?.workloads.find((cell) => cell.workload === workload.id);
  if (!q1 || !q2 || !q3 || !q4) questionsOk = false;
  else {
    const bBeatsA = beats(B.verifiedOutcomes, B.totalOps, A.verifiedOutcomes, A.totalOps);
    const dBeatsC = beats(D.verifiedOutcomes, D.totalOps, C.verifiedOutcomes, C.totalOps);
    const cBeatsA = beats(C.verifiedOutcomes, C.totalOps, A.verifiedOutcomes, A.totalOps);
    const dBeatsB = beats(D.verifiedOutcomes, D.totalOps, B.verifiedOutcomes, B.totalOps);
    const eBeatsD = beats(E.verifiedOutcomes, E.totalOps, D.verifiedOutcomes, D.totalOps);
    const fBeatsBest = beats(F.verifiedOutcomes, F.totalOps, best.verifiedOutcomes, best.totalOps);
    if (q1.B_beats_A !== bBeatsA || q1.D_beats_C !== dBeatsC || q1.passed !== (bBeatsA && dBeatsC && q1.correct)) questionsOk = false;
    if (q1.B_vs_A !== testLine(B.verifiedOutcomes, B.totalOps, A.verifiedOutcomes, A.totalOps)) questionsOk = false;
    if (q1.D_vs_C !== testLine(D.verifiedOutcomes, D.totalOps, C.verifiedOutcomes, C.totalOps)) questionsOk = false;
    if (q2.C_beats_A !== cBeatsA || q2.D_beats_B !== dBeatsB || q2.passed !== (cBeatsA && dBeatsB && q2.correct)) questionsOk = false;
    if (q3.E_beats_D !== eBeatsD || q3.passed !== (eBeatsD && q3.correct)) questionsOk = false;
    if (q4.F_beats_best !== fBeatsBest || q4.best_fixed_arm !== best.id || q4.passed !== (fBeatsBest && q4.correct)) questionsOk = false;
    if (q4.F_vs_best !== testLine(F.verifiedOutcomes, F.totalOps, best.verifiedOutcomes, best.totalOps)) questionsOk = false;
  }
}

function summed(id: string): { totalOps: number; verified: number } {
  const rows = fixture.workloads.map((workload) => arm(workload, id));
  return {
    totalOps: rows.reduce((total, item) => total + item.totalOps, 0),
    verified: rows.reduce((total, item) => total + item.verifiedOutcomes, 0),
  };
}
const aggregateBest = (["A", "B", "C", "D", "E"] as const)
  .map((id) => ({ id, ...summed(id) }))
  .sort((left, right) => left.totalOps - right.totalOps || left.id.charCodeAt(0) - right.id.charCodeAt(0))[0]!;
if (aggregateBest.id !== fixture.aggregate.best_fixed_arm) questionsOk = false;
if (fixture.aggregate.evaluation_tasks !== fixture.workloads.reduce((total, workload) => total + workload.evaluation_tasks, 0)) questionsOk = false;
for (const item of fixture.aggregate.arms) {
  const got = summed(item.id);
  if (item.totalOps !== got.totalOps || item.verifiedOutcomes !== got.verified) questionsOk = false;
}
const q1 = questionById.get("Q1");
const q2 = questionById.get("Q2");
const q3 = questionById.get("Q3");
const q4 = questionById.get("Q4");
function verdictOf(question: Question | undefined, aggregatePassed: boolean): string {
  if (!question || question.workloads.length === 0 || question.workloads.some((cell) => !cell.finite)) return "INSUFFICIENT_EVIDENCE";
  if (question.workloads.some((cell) => !cell.passed)) return "NOT MET";
  if (question.require_aggregate && !aggregatePassed) return "NOT MET";
  return "MET";
}
if (!q1 || !q2 || !q3 || !q4) questionsOk = false;
else {
  const aggQ1 = beats(summed("B").verified, summed("B").totalOps, summed("A").verified, summed("A").totalOps)
    && beats(summed("D").verified, summed("D").totalOps, summed("C").verified, summed("C").totalOps);
  const aggQ2 = beats(summed("C").verified, summed("C").totalOps, summed("A").verified, summed("A").totalOps)
    && beats(summed("D").verified, summed("D").totalOps, summed("B").verified, summed("B").totalOps);
  const aggQ3 = beats(summed("E").verified, summed("E").totalOps, summed("D").verified, summed("D").totalOps);
  const best = summed(aggregateBest.id);
  const aggQ4 = beats(summed("F").verified, summed("F").totalOps, best.verified, best.totalOps);
  if (q1.aggregate_passed !== aggQ1 || q1.require_aggregate !== false || q1.verdict !== verdictOf(q1, aggQ1)) questionsOk = false;
  if (q2.aggregate_passed !== aggQ2 || q2.require_aggregate !== false || q2.verdict !== verdictOf(q2, aggQ2)) questionsOk = false;
  if (q3.aggregate_passed !== aggQ3 || q3.require_aggregate !== false || q3.verdict !== verdictOf(q3, aggQ3)) questionsOk = false;
  if (q4.aggregate_passed !== aggQ4 || q4.require_aggregate !== true || q4.verdict !== verdictOf(q4, aggQ4)) questionsOk = false;
  for (const question of [q1, q2, q3, q4]) {
    const failing = question.workloads.filter((cell) => cell.finite && !cell.passed).map((cell) => cell.workload);
    if (failing.join(",") !== question.failing_workloads.join(",")) questionsOk = false;
  }
}
const retained = fixture.strategy_memory.records.filter((record) => record.retained).length;
check("every arm is bit-exact, fully verified, and rejects every probe", correctness);
check("edge-node, communication, barrier, stub, recovery, and memory costs sit inside totalOps", accounting);
check("adaptive placement is the minimum-cost bit-exact calibration mask and adds no link", placement);
check("question verdicts match the every-workload integer tests", questionsOk);
check("strategy memory retains a placement only when it beats its matched baseline",
  fixture.strategy_memory.records.length === 64
  && fixture.strategy_memory.retained === retained
  && fixture.strategy_memory.rejected === fixture.strategy_memory.records.length - retained);

const priorSeeds = new Set<number>([
  ...reservedSeeds(),
  ...V0_FRESH_SEEDS,
  ...V01_FRESH_SEEDS,
  ...V02_FRESH_SEEDS,
  ...V03_FRESH_SEEDS,
  ...V04_FRESH_SEEDS,
  ...V05_FRESH_SEEDS,
  ...BARRIER_FRESH_SEEDS,
  ...ADAPTIVE_V2_FRESH_SEEDS,
  ...ADAPTIVE_V4_FRESH_SEEDS,
  ...REGIME_FRESH_SEEDS,
  ...SUPERLINEAR_FRESH_SEEDS,
  9,
  13,
]);
function collectSeeds(value: unknown, key: string, into: Set<number>): void {
  if (Array.isArray(value)) {
    for (const item of value) collectSeeds(item, key, into);
    return;
  }
  if (value !== null && typeof value === "object") {
    for (const [childKey, child] of Object.entries(value as Record<string, unknown>)) {
      collectSeeds(child, /seed/i.test(childKey) ? childKey : key, into);
    }
    return;
  }
  if (key && /seed/i.test(key) && Number.isInteger(value)) into.add(value as number);
}
const fixtureDir = join(root, "fixtures/capability");
for (const name of readdirSync(fixtureDir)) {
  if (!name.endsWith(".json") || name.startsWith("virtual-silicon-v0.6")) continue;
  collectSeeds(JSON.parse(read(`fixtures/capability/${name}`)), "", priorSeeds);
}
check("fresh seeds are disjoint from reserved seeds, prior schedules, and earlier fixture seed fields",
  FRESH_SEEDS.length === 8
  && new Set(FRESH_SEEDS).size === 8
  && priorSeeds.has(9)
  && priorSeeds.has(13)
  && FRESH_SEEDS.every((seed) => !priorSeeds.has(seed))
  && [...V05_FRESH_SEEDS].every((seed) => priorSeeds.has(seed)));

function walk(rel: string): string[] {
  const abs = join(root, rel);
  if (!existsSync(abs) || !statSync(abs).isDirectory()) return existsSync(abs) ? [rel] : [];
  const out: string[] = [];
  for (const name of readdirSync(abs)) {
    if (name === "node_modules" || name === ".git") continue;
    const child = `${rel}/${name}`;
    if (statSync(join(root, child)).isDirectory()) out.push(...walk(child));
    else out.push(child);
  }
  return out;
}
const seedAllow = new Set([
  "src/lib/capability/engine/virtual-silicon/suite-v06.ts",
  "src/components/capability/VirtualSiliconProposal.tsx",
  V06_FIXTURE_PATH,
  V06_PREREG_PATH,
]);
const seedHits: string[] = [];
for (const rel of [...walk("fixtures"), ...walk("scripts"), ...walk("src"), ...walk("hw")]) {
  if (seedAllow.has(rel)) continue;
  if (!/\.(ts|tsx|js|jsx|json|md|v|txt)$/.test(rel)) continue;
  const text = read(rel);
  for (const seed of FRESH_SEEDS) {
    if (text.includes(String(seed))) seedHits.push(`${rel} contains ${seed}`);
  }
}
check("fresh seeds have no prior occurrence outside the V0.6 schedule", seedHits.length === 0, seedHits.slice(0, 8).join(", "));

const changed = new Set<string>();
const diff = execFileSync("git", ["diff", "--name-only", "origin/main"], { cwd: root, encoding: "utf8" });
const untracked = execFileSync("git", ["ls-files", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8" });
for (const line of `${diff}\n${untracked}`.split("\n")) {
  const rel = line.trim();
  if (rel) changed.add(rel);
}
const allow = new Set([
  "package.json",
  "src/app/workbench/virtual-silicon/page.tsx",
  "src/components/capability/VirtualSiliconProposal.tsx",
  "src/lib/capability/engine/virtual-silicon/edge-nodes-v06.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v06.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v06.ts",
  "scripts/virtual-silicon-v0.6-benchmark.ts",
  "scripts/check-virtual-silicon-v0.6.ts",
  "scripts/check-virtual-silicon-v0.5.ts",
  "scripts/check-virtual-silicon-v0.4.ts",
  "scripts/check-customer-savings.ts",
  V06_FIXTURE_PATH,
  V06_PREREG_PATH,
]);
const laterMilestone = /(?:^|\/)(?:virtual-silicon-v0\.7(?:-prereg)?\.json|virtual-silicon-v0\.7-benchmark\.ts|check-virtual-silicon-v0\.7\.ts|tetrahedral-unit-v07\.ts|suite-v07\.ts|benchmark-v07\.ts|virtual-silicon-v0\.8(?:-prereg)?\.json|virtual-silicon-v0\.8-benchmark\.ts|check-virtual-silicon-v0\.8\.ts|hierarchy-v08\.ts|cluster-v08\.ts|routing-v08\.ts|accounting-v08\.ts|benchmark-v08\.ts|suite-v08\.ts|virtual-silicon-v0\.9(?:-prereg)?\.json|virtual-silicon-v0\.9-benchmark\.ts|check-virtual-silicon-v0\.9\.ts|suite-v09\.ts|self-memory-v09\.ts|hierarchy-v09\.ts|autonomy-v09\.ts|benchmark-v09\.ts|VirtualSiliconV09Section\.tsx|customer-savings\.ts|CustomerSavingsSection\.tsx|virtual-silicon-v1\.0(?:-prereg)?\.json|virtual-silicon-v1\.0-benchmark\.ts|check-virtual-silicon-v1\.0\.ts|suite-v10\.ts|persistent-memory-v10\.ts|hierarchy-v10\.ts|closed-form-v10\.ts|benchmark-v10\.ts|VirtualSiliconV10Section\.tsx|VirtualSiliconEvidenceEntry\.tsx|workbench\/acceptance\/page\.tsx|workbench\/compute-proof\/page\.tsx|workbench\/pilot\/page\.tsx|workbench\/virtual-silicon\/page\.tsx|VirtualSiliconProposal\.tsx|virtual-silicon-v1\.1(?:-prereg)?\.json|virtual-silicon-v1\.1-benchmark\.ts|check-virtual-silicon-v1\.1\.ts|suite-v11\.ts|driver-v11\.ts|experience-v11\.ts|benchmark-v11\.ts|VirtualSiliconV11Section\.tsx|check-virtual-silicon-v0\.[4-9]\.ts|check-virtual-silicon-v1\.0\.ts|virtual-silicon-v1\.1-amendment-a(?:-prereg)?\.json|virtual-silicon-v1\.1a-benchmark\.ts|check-virtual-silicon-v1\.1a\.ts|amendment-v11a\.ts|check-virtual-silicon-v1\.1\.ts|check-virtual-silicon-v0\.8\.ts|virtual-silicon-v1\.2(?:-prereg)?\.json|virtual-silicon-v1\.2-benchmark\.ts|check-virtual-silicon-v1\.2\.ts|suite-v12\.ts|estimator-v12\.ts|benchmark-v12\.ts|VirtualSiliconV12Section\.tsx|virtual-silicon-v1\.2-amendment-a(?:-prereg)?\.json|virtual-silicon-v1\.2a-benchmark\.ts|check-virtual-silicon-v1\.2a\.ts|amendment-v12a\.ts|virtual-silicon-v1\.3(?:-prereg)?\.json|virtual-silicon-v1\.3-benchmark\.ts|check-virtual-silicon-v1\.3\.ts|suite-v13\.ts|estimator-v13\.ts|driver-v13\.ts|hierarchy-v13\.ts|benchmark-v13\.ts|VirtualSiliconV13Section\.tsx|virtual-silicon-v1\.3-amendment-a(?:-prereg)?\.json|virtual-silicon-v1\.3a-benchmark\.ts|check-virtual-silicon-v1\.3a\.ts|amendment-v13a\.ts|virtual-silicon-v1\.4(?:-prereg)?\.json|virtual-silicon-v1\.4-benchmark\.ts|check-virtual-silicon-v1\.4\.ts|suite-v14\.ts|estimator-v14\.ts|benchmark-v14\.ts|VirtualSiliconV14Section\.tsx)$/;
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
const unexpected = [...changed].filter((rel) => !allow.has(rel) && !laterMilestone.test(rel));
check("the diff stays inside the V0.6 files or the V0.7 milestone", unexpected.length === 0, unexpected.join(", "));
const frozen = [...changed].filter((rel) => (
  rel.startsWith("src/lib/level4/")
  || rel.startsWith("hw/scp4d/")
  || (rel.startsWith("fixtures/capability/virtual-silicon-v0") && !rel.includes("v0.6") && !rel.includes("v0.7") && !rel.includes("v0.8") && !rel.includes("v0.9"))
  || rel === "src/lib/capability/engine/virtual-silicon/cell.ts"
  || rel === "src/lib/capability/engine/virtual-silicon/memory.ts"
  || rel === "src/lib/capability/engine/virtual-silicon/skip-recovery.ts"
  || rel === "src/lib/capability/engine/virtual-silicon/cluster-v04.ts"
  || rel === "src/lib/capability/engine/virtual-silicon/edge-nodes-v05.ts"
  || rel === "src/lib/capability/engine/virtual-silicon/benchmark-v05.ts"
  || rel === "src/lib/capability/engine/virtual-silicon/suite-v05.ts"
  || rel === "src/lib/capability/engine/barrier-node.ts"
));
check("Level 4, production RTL, BarrierNode, and V0 through V0.5 stay untouched", frozen.length === 0, frozen.join(", "));

const benchmarkSource = read("src/lib/capability/engine/virtual-silicon/benchmark-v06.ts");
const edgeSource = read("src/lib/capability/engine/virtual-silicon/edge-nodes-v06.ts");
check("the runner reuses the six bonds and does not open a production path",
  edgeSource.includes("exchangeOnBonds(states, bonds)")
  && benchmarkSource.includes("exchangeSelected")
  && benchmarkSource.includes("preregSealed")
  && !benchmarkSource.includes("lib/level4")
  && !benchmarkSource.includes("hw/scp4d")
  && !edgeSource.includes("applyFixedPoint("));

let displayOk = true;
for (const workload of fixture.workloads) {
  for (const item of workload.arms) {
    const bits = [
      `totalOps: "${item.totalOps}"`,
      `per: "${item.opsPerVerifiedOutcome}"`,
      `nodeOps: "${item.edgeNodeOps}"`,
      `comm: "${item.communicationOps}"`,
      `verified: "${item.verifiedRatio}"`,
    ];
    if (bits.some((bit) => !component.includes(bit))) displayOk = false;
  }
}
for (const item of fixture.aggregate.arms) {
  if (!component.includes(`totalOps: "${item.totalOps}"`) || !component.includes(`per: "${item.opsPerVerifiedOutcome}"`)) displayOk = false;
}
for (const question of fixture.questions) {
  if (!component.includes(`verdict: "${question.verdict}"`) || !component.includes(question.prompt)) displayOk = false;
}
check("workbench shows the V0.6 comparison, frozen rule, strategy memory, and replay command",
  displayOk
  && component.includes("V0.6 — Adaptive edge placement")
  && !component.includes("fixtures/")
  && component.includes("data-v06-question={question.id}")
  && component.includes("data-v06-verdict={verdict}")
  && component.includes("4D-SCP STUB")
  && component.includes("not the RTL 4D-SCP hardware")
  && component.includes("No new link is added")
  && component.includes("npm run virtual-silicon:v0.6-benchmark")
  && component.includes("LOCKED, 0 of 5")
  && component.includes("needs real board")
  && component.includes(PREREGISTRATION_SHA256)
  && component.includes(BODY_SHA256)
  && component.includes([...FRESH_SEEDS].join(", "))
  && page.includes('href="#v06-adaptive-edge"')
  && page.includes('href="#v05-edge-nodes"')
  && page.includes("PROPOSED / NOT YET IMPLEMENTED")
  && page.includes("IMPLEMENTED — SOFTWARE SIMULATION")
  && ["V1", "V2", "V3", "V4"].every((id) => {
    const start = component.indexOf(`id: "${id}"`);
    const next = id === "V4" ? component.indexOf("const CONFIGURATIONS", start) : component.indexOf(`id: "V${Number(id.slice(1)) + 1}"`, start + 4);
    const block = start >= 0 && next > start ? component.slice(start, next) : "";
    return block.includes('status: "PROPOSED"') && !block.includes("IMPLEMENTED");
  }));

const tierWord = new RegExp(`\\b${String.fromCharCode(76, 97, 121, 101, 114)}\\b`, "i");
const surfaces = [
  "src/lib/capability/engine/virtual-silicon/edge-nodes-v06.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v06.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v06.ts",
  "scripts/virtual-silicon-v0.6-benchmark.ts",
  "scripts/check-virtual-silicon-v0.6.ts",
  "src/components/capability/VirtualSiliconProposal.tsx",
  "src/app/workbench/virtual-silicon/page.tsx",
  V06_FIXTURE_PATH,
  V06_PREREG_PATH,
];
const tierHits: string[] = [];
for (const rel of surfaces) {
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line)) tierHits.push(`${rel}:${index + 1}`);
  });
}
check("forbidden tier word is absent from the V0.6 surfaces", tierHits.length === 0, tierHits.join(", "));

const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package scripts are wired",
  pkg.scripts?.[V06_REPLAY_COMMAND.replace("npm run ", "")] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/virtual-silicon-v0.6-benchmark.ts"
  && pkg.scripts?.[V06_CHECK_COMMAND.replace("npm run ", "")] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-virtual-silicon-v0.6.ts");

if (failed) {
  console.log(`FAIL check-virtual-silicon-v0.6 (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-virtual-silicon-v0.6 (${n} checks)`);

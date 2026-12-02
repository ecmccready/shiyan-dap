/**
 * TEST ONLY. BarrierNode v1 stays an experimental software simulation.
 * It does not modify Adaptive v4, Adaptive v3, Level 4, or a physical board.
 *
 * Run: npm run check:barrier-node-v1
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { FRESH_SEEDS as ADAPTIVE_V2_FRESH_SEEDS, PRIOR_SEEDS } from "../src/lib/capability/engine/tetrahedral/adaptive-v2";
import { FRESH_SEEDS as ADAPTIVE_V3_FRESH_SEEDS } from "../src/lib/capability/engine/tetrahedral/regime-suite";
import { FRESH_SEEDS as ADAPTIVE_V4_FRESH_SEEDS } from "../src/lib/capability/engine/tetrahedral/adaptive-v4-suite";
import { EXCLUDED_SEEDS as SUPERLINEAR_EXCLUDED_SEEDS, FRESH_SEEDS as SUPERLINEAR_FRESH_SEEDS } from "../src/lib/capability/engine/superlinear-leverage";
import { FRESH_SEEDS, reservedSeeds } from "../src/lib/capability/engine/barrier-node-suite";
import { BARRIER_DECLARED, demonstrateBarrierNode } from "../src/lib/capability/engine/barrier-node";
import {
  BARRIER_CHECK_COMMAND,
  BARRIER_CRITICAL_PATH_LABEL,
  BARRIER_FIXTURE_PATH,
  BARRIER_PREREG_PATH,
  BARRIER_REPLAY_COMMAND,
  LEVERAGE_FORMULA,
  SUCCESS_CONDITION,
  buildBarrierNodeV1Fixture,
  leverageVerdict,
  preregistrationPolicy,
} from "../src/lib/capability/engine/barrier-node-benchmark";
import { STATUS_LABEL } from "../src/lib/capability/engine/tetrahedral/benchmark";
import { sha256Text, stableJson } from "../src/lib/capability/engine/hash";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const sha = (text: string) => createHash("sha256").update(text).digest("hex");

const BODY_SHA256 = "f7d4bd79898f02c2e6194c52a087995e9a2d6e0def90f162b29817e73eac25d6";
const FILE_SHA256 = "2b642b2a0994449e4674e5e5cabf03d3d30e48fa9eb3d9ae982e068e2495db5a";
const PREREGISTRATION_SHA256 = "5206ef8c3b6dae4f35c9797d08e7d20259822622cebf8229f6517960b6c0d2cd";
const PREREGISTRATION_FILE_SHA256 = "0ce11477fc05975b88b47d0917f121814b3c2389b22ab9fede1ed6a218009a68";

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

const built = buildBarrierNodeV1Fixture();
const again = buildBarrierNodeV1Fixture();
const fixtureText = read(BARRIER_FIXTURE_PATH);
const preregText = read(BARRIER_PREREG_PATH);
check("replay is deterministic", built.text === again.text && built.hash === again.hash && built.preregHash === again.preregHash && built.fileSha256 === again.fileSha256);
check("committed fixture and preregistration match the replay", fixtureText === built.text && preregText === built.preregText);
check("body, file, and preregistration hashes are the committed values",
  built.hash === BODY_SHA256
  && sha(fixtureText) === FILE_SHA256
  && built.fileSha256 === FILE_SHA256
  && built.preregHash === PREREGISTRATION_SHA256
  && sha(preregText) === PREREGISTRATION_FILE_SHA256);

const preregParsed = JSON.parse(preregText) as {
  preregistrationHash: string;
  policy: ReturnType<typeof preregistrationPolicy>;
  fresh_seeds: number[];
  reserved_seed_rule: string;
  tasks: { taskId: string; seed: number }[];
};
const preregBody = JSON.parse(preregText) as Record<string, unknown>;
delete preregBody.preregistrationHash;
check("preregistration hash is the frozen spec, sealed before the arm results",
  sha256Text(stableJson(preregBody)) === PREREGISTRATION_SHA256
  && preregParsed.preregistrationHash === PREREGISTRATION_SHA256
  && stableJson(preregParsed.policy) === stableJson(preregistrationPolicy())
  && preregParsed.policy.leverage_formula === LEVERAGE_FORMULA
  && preregParsed.policy.success_condition === SUCCESS_CONDITION
  && preregParsed.policy.declared.expectedBarrierLoopOpsPerTask === BARRIER_DECLARED.expectedBarrierLoopOpsPerTask
  && preregParsed.policy.loop_rule.includes("maxIterations is 16")
  && preregParsed.policy.barrier_rule.includes("x = 0")
  && preregParsed.policy.relation_rule.includes("y,x + y,x = z")
  && preregParsed.reserved_seed_rule.includes("reservedSeeds()")
  && !preregText.includes("leverageRatio")
  && !preregText.includes("sequential_total_operations"));

type Arm = {
  id: string;
  name: string;
  barrier: boolean;
  base_operations: number;
  verification_operations: number;
  coordination_operations: number;
  memory_store_operations: number;
  memory_retrieve_operations: number;
  memory_verify_operations: number;
  barrier_loop_operations: number;
  sequential_total_operations: number;
  verified_useful_outcomes: number;
  tasks: number;
  probes_rejected: number;
  early_half: { sequential_operations: number; tasks: number; verified_useful_outcomes: number; reused_experience: number; barrier_loop_operations: number };
  late_half: { sequential_operations: number; tasks: number; verified_useful_outcomes: number; reused_experience: number; barrier_loop_operations: number };
};

type Row = {
  taskId: string;
  seed: number;
  pass: number;
  signature: string;
  reused: boolean;
  stored: boolean;
  fallback: boolean;
  modulated: boolean;
  verified: boolean;
  probeRejected: boolean;
  base: number;
  verification: number;
  coordination: number;
  memoryStore: number;
  memoryRetrieve: number;
  memoryVerify: number;
  barrierLoopOps: number;
  sequential: number;
  candidateX: number | null;
  barrierIterations: number;
  barrierConverged: boolean;
};

const fixture = JSON.parse(fixtureText) as {
  status: string;
  power: string;
  physical_allocator: boolean;
  automatic_charging: boolean;
  contains_phi: boolean;
  clinical_claims: boolean;
  level_4_writes: boolean;
  silicon_speedup_claimed: boolean;
  units_are_not_directly_comparable: boolean;
  critical_path_label: string;
  acquisition_gate: { status_line: string; met_count: number; condition_count: number };
  preregistrationHash: string;
  preregistration_file_sha256: string;
  leverage_formula: string;
  leverageRatio: number | null;
  verdict: string;
  success_condition: string;
  success: {
    verdict: string;
    met: boolean;
    leverageRatio: number | null;
    verifiedOutcomes_C: number;
    verifiedOutcomes_E: number;
    sequentialTotalOps_C: number;
    sequentialTotalOps_E: number;
    barrierLoopOps_E: number;
    costs_counted: boolean;
  };
  suite: { seeds: number[]; tasks: number; passes: number };
  arms: Record<"C" | "E", Arm>;
  barrier: {
    orbit: number[];
    iterations: number;
    candidate_x: number;
    terminal_u: number;
    converged: boolean;
    barrier_loop_operations: number;
    barrier_loop_operations_per_task: number;
    modulated_count: number;
    fallback_count: number;
    reused_experience_count: number;
  };
  arm_c_rows: Row[];
  arm_e_rows: Row[];
  replay: { command: string; alias: string; check: string };
  software_host_timing: { stored: boolean };
  barrier_contract_demonstration: Record<string, boolean>;
  system_model: { kind: string; status: string; level4Writes: boolean };
  fixture_sha256: string;
};

const costsCounted = fixture.arms.C.sequential_total_operations === fixture.arms.C.base_operations + fixture.arms.C.verification_operations + fixture.arms.C.coordination_operations + fixture.arms.C.memory_store_operations + fixture.arms.C.memory_retrieve_operations + fixture.arms.C.memory_verify_operations + fixture.arms.C.barrier_loop_operations
  && fixture.arms.E.sequential_total_operations === fixture.arms.E.base_operations + fixture.arms.E.verification_operations + fixture.arms.E.coordination_operations + fixture.arms.E.memory_store_operations + fixture.arms.E.memory_retrieve_operations + fixture.arms.E.memory_verify_operations + fixture.arms.E.barrier_loop_operations
  && fixture.arms.E.barrier_loop_operations === fixture.suite.tasks * BARRIER_DECLARED.expectedBarrierLoopOpsPerTask
  && fixture.arms.C.barrier_loop_operations === 0;
const decision = leverageVerdict({
  tasks: fixture.suite.tasks,
  verifiedC: fixture.arms.C.verified_useful_outcomes,
  sequentialC: fixture.arms.C.sequential_total_operations,
  verifiedE: fixture.arms.E.verified_useful_outcomes,
  sequentialE: fixture.arms.E.sequential_total_operations,
  probesC: fixture.arms.C.probes_rejected,
  probesE: fixture.arms.E.probes_rejected,
  costsCounted,
});
const insufficient = leverageVerdict({
  tasks: 1,
  verifiedC: 0,
  sequentialC: 1,
  verifiedE: 1,
  sequentialE: 1,
  probesC: 1,
  probesE: 1,
  costsCounted: true,
});

check("status, units, and the locked gate stay in place",
  fixture.status === STATUS_LABEL
  && fixture.critical_path_label === BARRIER_CRITICAL_PATH_LABEL
  && fixture.silicon_speedup_claimed === false
  && fixture.units_are_not_directly_comparable === true
  && fixture.software_host_timing.stored === false
  && fixture.power === "needs real board"
  && fixture.physical_allocator === false
  && fixture.level_4_writes === false
  && fixture.automatic_charging === false
  && fixture.contains_phi === false
  && fixture.clinical_claims === false
  && fixture.acquisition_gate.status_line === "LOCKED"
  && fixture.acquisition_gate.met_count === 0
  && fixture.acquisition_gate.condition_count === 5
  && fixture.replay.command === BARRIER_REPLAY_COMMAND
  && fixture.replay.alias === "npm run tetrahedral:barrier-node-benchmark"
  && fixture.replay.check === BARRIER_CHECK_COMMAND
  && fixture.preregistration_file_sha256 === PREREGISTRATION_FILE_SHA256
  && fixture.fixture_sha256 === BODY_SHA256
  && fixture.system_model.kind === "SystemModel"
  && fixture.system_model.status === "proposed"
  && fixture.system_model.level4Writes === false
  && !fixtureText.includes("host_elapsed"));

check("the stored verdict is the pre-registered comparison",
  fixture.leverage_formula === LEVERAGE_FORMULA
  && fixture.success_condition === SUCCESS_CONDITION
  && fixture.success_condition.includes("Leverage > 1.0")
  && !fixture.success_condition.includes("> 2")
  && fixture.verdict === decision.verdict
  && fixture.success.verdict === decision.verdict
  && fixture.success.met === (decision.verdict === "MET")
  && fixture.leverageRatio === decision.leverageRatio
  && fixture.success.leverageRatio === decision.leverageRatio
  && fixture.success.verifiedOutcomes_C === fixture.arms.C.verified_useful_outcomes
  && fixture.success.verifiedOutcomes_E === fixture.arms.E.verified_useful_outcomes
  && fixture.success.sequentialTotalOps_C === fixture.arms.C.sequential_total_operations
  && fixture.success.sequentialTotalOps_E === fixture.arms.E.sequential_total_operations
  && fixture.success.barrierLoopOps_E === fixture.arms.E.barrier_loop_operations
  && fixture.success.costs_counted === costsCounted
  && costsCounted
  && insufficient.verdict === "INSUFFICIENT_EVIDENCE"
  && insufficient.leverageRatio === null
  && fixture.suite.seeds.join(",") === [...FRESH_SEEDS].join(",")
  && preregParsed.fresh_seeds.join(",") === [...FRESH_SEEDS].join(",")
  && preregParsed.tasks.length === fixture.suite.tasks
  && fixture.suite.passes === 2
  && fixture.arms.C.name === "Adaptive v4"
  && fixture.arms.E.name === "Adaptive v4 + BarrierNode"
  && fixture.arms.C.barrier === false
  && fixture.arms.E.barrier === true);

const arms = [fixture.arms.C, fixture.arms.E];
const halvesOk = arms.every((arm) =>
  arm.early_half.sequential_operations + arm.late_half.sequential_operations === arm.sequential_total_operations
  && arm.early_half.tasks + arm.late_half.tasks === arm.tasks
  && arm.early_half.barrier_loop_operations + arm.late_half.barrier_loop_operations === arm.barrier_loop_operations);
const probesOk = arms.every((arm) => arm.probes_rejected === arm.tasks && arm.tasks === fixture.suite.tasks);
check("both arms reject every unverified probe and sequential totals include every counted operation",
  probesOk
  && halvesOk
  && fixture.arms.E.verified_useful_outcomes === fixture.arms.E.tasks
  && fixture.arms.E.verified_useful_outcomes >= fixture.arms.C.verified_useful_outcomes
  && fixture.arms.C.barrier_loop_operations === 0
  && fixture.arms.E.barrier_loop_operations === fixture.suite.tasks * 46
  && fixture.barrier.barrier_loop_operations === fixture.arms.E.barrier_loop_operations
  && fixture.barrier.orbit.join(",") === BARRIER_DECLARED.expectedOrbit.join(",")
  && fixture.barrier.orbit[0] === 256
  && fixture.barrier.orbit[fixture.barrier.orbit.length - 1] === 0
  && fixture.barrier.iterations === 9
  && fixture.barrier.candidate_x === 0
  && fixture.barrier.terminal_u === 0
  && fixture.barrier.converged === true
  && fixture.barrier.barrier_loop_operations_per_task === 46);

const seen = new Map<string, number>();
const causal: string[] = [];
fixture.arm_e_rows.forEach((row, index) => {
  const parts = row.base + row.verification + row.coordination + row.memoryStore + row.memoryRetrieve + row.memoryVerify + row.barrierLoopOps;
  const twin = fixture.arm_c_rows[index];
  if (!twin || twin.taskId !== row.taskId) causal.push(`${row.taskId} task order`);
  if (parts !== row.sequential) causal.push(`${row.taskId} sequential`);
  if (!row.probeRejected || !row.verified) causal.push(`${row.taskId} probe or verification`);
  if (row.signature.includes("expectedBeneficialDepth") || row.signature.includes("reference")) causal.push(`${row.taskId} signature`);
  if (!(FRESH_SEEDS as readonly number[]).includes(row.seed)) causal.push(`${row.taskId} seed`);
  if (row.barrierLoopOps !== 46 || row.candidateX !== 0 || row.barrierIterations !== 9 || row.barrierConverged !== true) {
    causal.push(`${row.taskId} barrier`);
  }
  if (twin && (twin.barrierLoopOps !== 0 || twin.modulated || twin.candidateX !== null)) causal.push(`${row.taskId} arm C barrier`);
  const prior = seen.get(row.signature);
  if (row.reused || row.modulated) {
    if (!row.modulated || !row.reused) causal.push(`${row.taskId} reuse was not the barrier modulation`);
    if (prior === undefined || prior >= index) causal.push(`${row.taskId} reuse without a prior record`);
    if (row.memoryVerify <= 0 || row.verification <= 0) causal.push(`${row.taskId} reuse without verify cost`);
    if (row.stored) causal.push(`${row.taskId} stored during reuse`);
  } else if (prior !== undefined && !row.fallback) {
    causal.push(`${row.taskId} ignored a stored record without fallback`);
  }
  if (row.stored) {
    if (!row.verified || !row.probeRejected) causal.push(`${row.taskId} stored an unverified outcome`);
    if (prior !== undefined) causal.push(`${row.taskId} stored a duplicate`);
    if (row.memoryStore <= 0) causal.push(`${row.taskId} store without cost`);
    seen.set(row.signature, index);
  }
});
const demonstration = demonstrateBarrierNode();
check("Arm E memory is causal, the loop reaches 0, and unverified probes stay out of memory",
  causal.length === 0
  && fixture.arm_e_rows.length === fixture.suite.tasks
  && fixture.arm_c_rows.length === fixture.suite.tasks
  && fixture.barrier.modulated_count === fixture.arm_e_rows.filter((row) => row.modulated).length
  && fixture.barrier.reused_experience_count === fixture.arm_e_rows.filter((row) => row.reused).length
  && fixture.barrier.fallback_count === fixture.arm_e_rows.filter((row) => row.fallback).length
  && fixture.arm_e_rows.reduce((sum, row) => sum + row.barrierLoopOps, 0) === fixture.arms.E.barrier_loop_operations
  && fixture.arm_e_rows.reduce((sum, row) => sum + row.memoryStore, 0) === fixture.arms.E.memory_store_operations
  && fixture.arm_e_rows.reduce((sum, row) => sum + row.memoryRetrieve, 0) === fixture.arms.E.memory_retrieve_operations
  && fixture.arm_e_rows.reduce((sum, row) => sum + row.memoryVerify, 0) === fixture.arms.E.memory_verify_operations
  && Object.values(fixture.barrier_contract_demonstration).every((value) => value === true)
  && Object.values(demonstration).every((value) => value === true)
  && demonstration.contracts_from_one_to_zero
  && demonstration.cap_stops_before_zero
  && demonstration.unverified_store_rejected
  && demonstration.probe_store_rejected
  && demonstration.future_record_invisible,
  causal.slice(0, 8).join(", "));

function walk(rel: string): string[] {
  const abs = join(root, rel);
  if (!existsSync(abs)) return [];
  if (!statSync(abs).isDirectory()) return [rel];
  const out: string[] = [];
  for (const name of readdirSync(abs)) {
    const child = `${rel}/${name}`;
    if (statSync(join(root, child)).isDirectory()) out.push(...walk(child));
    else out.push(child);
  }
  return out;
}

const seedAllow = new Set([
  "src/lib/capability/engine/barrier-node-suite.ts",
  BARRIER_FIXTURE_PATH,
  BARRIER_PREREG_PATH,
]);
const seedHits: string[] = [];
for (const rel of [...walk("fixtures"), ...walk("scripts"), ...walk("src")]) {
  if (seedAllow.has(rel)) continue;
  if (!/\.(ts|tsx|js|jsx|json|md|mjs)$/.test(rel)) continue;
  const text = read(rel);
  for (const seed of FRESH_SEEDS) {
    if (new RegExp(`(?<![0-9.])${seed}(?![0-9.])`).test(text)) seedHits.push(`${rel} contains ${seed}`);
  }
}
const reserved = new Set<number>([
  ...reservedSeeds(),
  ...PRIOR_SEEDS,
  ...ADAPTIVE_V2_FRESH_SEEDS,
  ...ADAPTIVE_V3_FRESH_SEEDS,
  ...ADAPTIVE_V4_FRESH_SEEDS,
  ...SUPERLINEAR_EXCLUDED_SEEDS,
  ...SUPERLINEAR_FRESH_SEEDS,
  9,
  13,
  137,
]);
check("fresh seeds have no prior occurrence outside the BarrierNode stream", seedHits.length === 0, seedHits.slice(0, 8).join(", "));
const priorFresh = [
  ...PRIOR_SEEDS,
  ...ADAPTIVE_V2_FRESH_SEEDS,
  ...ADAPTIVE_V3_FRESH_SEEDS,
  ...ADAPTIVE_V4_FRESH_SEEDS,
  ...SUPERLINEAR_EXCLUDED_SEEDS,
  ...SUPERLINEAR_FRESH_SEEDS,
];
check("fresh seeds are outside the reserved and previously used set",
  FRESH_SEEDS.every((seed) => !reserved.has(seed))
  && new Set(FRESH_SEEDS).size === FRESH_SEEDS.length
  && priorFresh.every((seed) => reserved.has(seed))
  && reserved.has(137));

const bench = read("src/lib/capability/engine/barrier-node-benchmark.ts");
const nodeSource = read("src/lib/capability/engine/barrier-node.ts");
const runner = bench.slice(bench.indexOf("function runAdaptiveTask"), bench.indexOf("// RUNNER_END"));
check("selection, execution, and BarrierNode do not read the beneficial-depth label",
  runner.length > 0
  && !runner.includes("expectedBeneficialDepth")
  && !nodeSource.includes("expectedBeneficialDepth")
  && runner.includes("selectInitialDepthV3")
  && runner.includes("adjustDepthV3")
  && runner.includes("screenHit")
  && runner.includes('mode === "E"')
  && nodeSource.includes("probeRejected: false")
  && !nodeSource.includes("lib/level4")
  && !nodeSource.includes("writeFile"));

const proof = read("src/app/workbench/compute-proof/page.tsx");
const universal = read("src/app/workbench/universal-improvement/page.tsx");
const section = read("src/components/capability/BarrierNodeV1Section.tsx");
const diagram = read("src/components/capability/MultiscaleComputeHierarchy.tsx");
const superlinear = JSON.parse(read("fixtures/capability/superlinear-leverage-v1.json")) as { experiment: { verdict: string } };
check("both workbench pages show BarrierNode and keep the prior sections",
  universal.includes("<BarrierNodeV1Section")
  && universal.includes("<TetrahedralAdaptiveV4Section")
  && universal.includes("<GoverningRatiosSection")
  && universal.includes("<TetrahedralAdaptiveSection")
  && universal.includes("<TetrahedralLevel3Section")
  && universal.includes("<TetrahedralClusterSection")
  && proof.includes('<BarrierNodeV1Section variant="note"')
  && proof.includes('<TetrahedralAdaptiveV4Section variant="note"')
  && proof.includes("<TetrahedralAdaptiveV3Section")
  && proof.includes("<TetrahedralEfficiencySection")
  && proof.includes("<TetrahedralAdaptiveSection")
  && proof.includes("<TetrahedralLevel3Section")
  && proof.includes("<TetrahedralClusterSection")
  && proof.includes("<GoverningRatiosSection")
  && section.includes("barrier-node-v1.json")
  && section.includes('id="barrier-node-v1"')
  && section.includes("/workbench/universal-improvement#barrier-node-v1")
  && section.includes("y,x + y,x = z")
  && section.includes("x,y + x,y = x")
  && section.includes("Barrier loop")
  && section.includes("data-leverage-formula")
  && section.includes("needs real board")
  && section.includes("LOCKED, 0 of 5")
  && section.includes("No PHI")
  && section.includes("No clinical claims")
  && section.includes("NOT MET")
  && section.includes("INSUFFICIENT_EVIDENCE")
  && section.includes("from 1 to 0")
  && !section.includes("use client")
  && !section.includes("capability/engine")
  && diagram.includes("Conceptual hierarchy. The higher levels are proposed extensions, not all completed or performance-validated.")
  && superlinear.experiment.verdict === "NOT MET");

const engineImport = /from\s+["'][^"']*capability\/engine\/barrier-node|import\s*\(\s*["'][^"']*capability\/engine\/barrier-node/;
const routeFile = /\/(page|route)\.(tsx|ts|jsx|js)$/;
const importers: string[] = [];
for (const rel of [...walk("src/app").filter((item) => routeFile.test(item)), ...walk("src/lib/level4")]) {
  if (engineImport.test(read(rel))) importers.push(rel);
}
check("no production route or Level 4 file imports BarrierNode", importers.length === 0, importers.join(", "));
check("engine barrels do not export BarrierNode or Adaptive v4",
  !read("src/lib/capability/engine/index.ts").includes("barrier-node")
  && !read("src/lib/capability/engine/index.ts").includes("adaptive-v4")
  && !read("src/lib/capability/engine/tetrahedral/index.ts").includes("barrier-node")
  && !read("src/lib/capability/engine/tetrahedral/index.ts").includes("adaptive-v4"));

const tier = String.fromCharCode(76, 97, 121, 101, 114);
const tierWord = new RegExp(`\\b${tier}\\b`, "i");
const surfaces = [
  "src/lib/capability/engine/barrier-node.ts",
  "src/lib/capability/engine/barrier-node-suite.ts",
  "src/lib/capability/engine/barrier-node-benchmark.ts",
  "scripts/barrier-node-benchmark.ts",
  "scripts/check-barrier-node-v1.ts",
  "src/components/capability/BarrierNodeV1Section.tsx",
  "src/app/workbench/universal-improvement/page.tsx",
  "src/app/workbench/compute-proof/page.tsx",
  "package.json",
  BARRIER_FIXTURE_PATH,
  BARRIER_PREREG_PATH,
];
const tierHits: string[] = [];
for (const rel of surfaces) {
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line)) tierHits.push(`${rel}:${index + 1}`);
  });
}
check("forbidden tier word is absent from the BarrierNode surfaces", tierHits.length === 0, tierHits.slice(0, 12).join(", "));

const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package scripts are wired",
  pkg.scripts?.["capability:barrier-node-benchmark"]?.includes("scripts/barrier-node-benchmark.ts") === true
  && pkg.scripts?.["tetrahedral:barrier-node-benchmark"]?.includes("scripts/barrier-node-benchmark.ts") === true
  && pkg.scripts?.["check:barrier-node-v1"]?.includes("scripts/check-barrier-node-v1.ts") === true);

const untouched = [
  "src/lib/level4",
  "hw",
  "src/lib/capability/engine/tetrahedral/adaptive-v3.ts",
  "src/lib/capability/engine/tetrahedral/adaptive-v3-benchmark.ts",
  "src/lib/capability/engine/tetrahedral/adaptive-v4-benchmark.ts",
  "src/lib/capability/engine/tetrahedral/adaptive-v4-suite.ts",
  "src/lib/capability/engine/tetrahedral/verified-memory.ts",
  "fixtures/capability/adaptive-compute-v03.json",
  "fixtures/capability/hybrid-addrw12-fix-v1.json",
  "fixtures/capability/tetrahedral-cell-v1.json",
  "fixtures/capability/tetrahedral-cluster-l2-v1.json",
  "fixtures/capability/tetrahedral-cluster-l3-v1.json",
  "fixtures/capability/tetrahedral-adaptive-v1.json",
  "fixtures/capability/tetrahedral-adaptive-v2.json",
  "fixtures/capability/tetrahedral-adaptive-v3.json",
  "fixtures/capability/tetrahedral-adaptive-v3-prereg.json",
  "fixtures/capability/tetrahedral-adaptive-v4.json",
  "fixtures/capability/tetrahedral-adaptive-v4-prereg.json",
  "fixtures/capability/superlinear-leverage-v1.json",
  "fixtures/capability/superlinear-leverage-v1-prereg.json",
];
const dirty = untouched.filter((rel) => execFileSync("git", ["diff", "--name-only", "origin/main", "--", rel], { cwd: root, encoding: "utf8" }).trim() !== "");
check("Level 4, RTL, Adaptive v4, and the frozen fixtures are untouched versus main", dirty.length === 0, dirty.join(", "));

if (failed) {
  console.log(`FAIL check-barrier-node-v1 (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-barrier-node-v1 (${n} checks)`);

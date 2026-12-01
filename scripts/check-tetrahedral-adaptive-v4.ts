/**
 * TEST ONLY. Adaptive v4 stays an experimental software simulation.
 * It does not replace Adaptive v3, the fixed-depth benchmarks, or a physical board.
 *
 * Run: npm run check:tetrahedral-adaptive-v4
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { FRESH_SEEDS as ADAPTIVE_V2_FRESH_SEEDS, PRIOR_SEEDS } from "../src/lib/capability/engine/tetrahedral/adaptive-v2";
import { FRESH_SEEDS as ADAPTIVE_V3_FRESH_SEEDS } from "../src/lib/capability/engine/tetrahedral/regime-suite";
import { EXCLUDED_SEEDS as SUPERLINEAR_EXCLUDED_SEEDS, FRESH_SEEDS as SUPERLINEAR_FRESH_SEEDS } from "../src/lib/capability/engine/superlinear-leverage";
import { FRESH_SEEDS } from "../src/lib/capability/engine/tetrahedral/adaptive-v4-suite";
import {
  ADAPTIVE_V4_CHECK_COMMAND,
  ADAPTIVE_V4_CRITICAL_PATH_LABEL,
  ADAPTIVE_V4_FIXTURE_PATH,
  ADAPTIVE_V4_PREREG_PATH,
  ADAPTIVE_V4_REPLAY_COMMAND,
  LEVERAGE_FORMULA,
  SUCCESS_CONDITION_V4,
  buildTetrahedralAdaptiveV4Fixture,
  leverageVerdict,
  preregistrationPolicy,
} from "../src/lib/capability/engine/tetrahedral/adaptive-v4-benchmark";
import { demonstrateMemoryContract } from "../src/lib/capability/engine/tetrahedral/verified-memory";
import { STATUS_LABEL } from "../src/lib/capability/engine/tetrahedral/benchmark";
import { sha256Text, stableJson } from "../src/lib/capability/engine/hash";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const sha = (text: string) => createHash("sha256").update(text).digest("hex");

const BODY_SHA256 = "0ca9dd947dcfdb220ddd2b35406abe4b7cdd8d6fa0af1b7d559fba7a8e8cc134";
const FILE_SHA256 = "7d0632e1ad59a3abbaf60b98406e125b0f475f6833a2a3e182fed7973ce61a1a";
const PREREGISTRATION_SHA256 = "5de2fe7b20dfbdd32541fc0709d5187c62653111f6a43b5966b84f8ddf47da91";
const PREREGISTRATION_FILE_SHA256 = "03cf86983fcf6b0cb04f5cdca6be5bdc91704c90d298c23a1fcc9b00c4b151da";

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

const built = buildTetrahedralAdaptiveV4Fixture();
const again = buildTetrahedralAdaptiveV4Fixture();
const fixtureText = read(ADAPTIVE_V4_FIXTURE_PATH);
const preregText = read(ADAPTIVE_V4_PREREG_PATH);
check("replay is deterministic", built.text === again.text && built.hash === again.hash && built.preregHash === again.preregHash && built.fileSha256 === again.fileSha256);
check("committed fixture and preregistration match the replay", fixtureText === built.text && preregText === built.preregText);
check("body, file, and preregistration hashes are the committed values",
  built.hash === BODY_SHA256
  && sha(fixtureText) === FILE_SHA256
  && built.fileSha256 === FILE_SHA256
  && built.preregHash === PREREGISTRATION_SHA256
  && sha(preregText) === PREREGISTRATION_FILE_SHA256);

const preregParsed = JSON.parse(preregText) as { preregistrationHash: string; policy: ReturnType<typeof preregistrationPolicy>; fresh_seeds: number[]; tasks: { taskId: string }[] };
const preregBody = JSON.parse(preregText) as Record<string, unknown>;
delete preregBody.preregistrationHash;
check("preregistration hash is the frozen spec, sealed before the arm results",
  sha256Text(stableJson(preregBody)) === PREREGISTRATION_SHA256
  && preregParsed.preregistrationHash === PREREGISTRATION_SHA256
  && stableJson(preregParsed.policy) === stableJson(preregistrationPolicy())
  && preregParsed.policy.leverage_formula === LEVERAGE_FORMULA
  && preregParsed.policy.success_condition === SUCCESS_CONDITION_V4
  && !preregText.includes("leverageRatio")
  && !preregText.includes("sequential_total_operations"));

type Arm = {
  id: string;
  name: string;
  memory: boolean;
  base_operations: number;
  verification_operations: number;
  coordination_operations: number;
  memory_store_operations: number;
  memory_retrieve_operations: number;
  memory_verify_operations: number;
  sequential_total_operations: number;
  verified_useful_outcomes: number;
  tasks: number;
  probes_rejected: number;
  early_half: { sequential_operations: number; tasks: number; verified_useful_outcomes: number; reused_experience: number };
  late_half: { sequential_operations: number; tasks: number; verified_useful_outcomes: number; reused_experience: number };
};

type Row = {
  taskId: string;
  seed: number;
  signature: string;
  reused: boolean;
  stored: boolean;
  fallback: boolean;
  verified: boolean;
  probeRejected: boolean;
  base: number;
  verification: number;
  coordination: number;
  memoryStore: number;
  memoryRetrieve: number;
  memoryVerify: number;
  sequential: number;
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
  success: { verdict: string; met: boolean; leverageRatio: number | null; verifiedOutcomes_C: number; verifiedOutcomes_D: number; sequentialTotalOps_C: number; sequentialTotalOps_D: number };
  suite: { seeds: number[]; tasks: number; passes: number };
  arms: Record<"A" | "B" | "C" | "D", Arm>;
  memory: { memory_store_operations: number; memory_retrieve_operations: number; memory_verify_operations: number; reused_experience_count: number; stored_experience_count: number; fallback_count: number; early_half_reused: number; late_half_reused: number };
  arm_d_rows: Row[];
  replay: { command: string; check: string };
  software_host_timing: { stored: boolean };
  memory_contract_demonstration: Record<string, boolean>;
  fixture_sha256: string;
};

const arms = [fixture.arms.A, fixture.arms.B, fixture.arms.C, fixture.arms.D];
const decision = leverageVerdict({
  tasks: fixture.suite.tasks,
  verifiedC: fixture.arms.C.verified_useful_outcomes,
  sequentialC: fixture.arms.C.sequential_total_operations,
  verifiedD: fixture.arms.D.verified_useful_outcomes,
  sequentialD: fixture.arms.D.sequential_total_operations,
  probesRejected: arms.map((arm) => arm.probes_rejected),
});
const insufficient = leverageVerdict({ tasks: 1, verifiedC: 0, sequentialC: 1, verifiedD: 1, sequentialD: 1, probesRejected: [1, 1, 1, 1] });

check("status, units, and the locked gate stay in place",
  fixture.status === STATUS_LABEL
  && fixture.critical_path_label === ADAPTIVE_V4_CRITICAL_PATH_LABEL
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
  && fixture.replay.command === ADAPTIVE_V4_REPLAY_COMMAND
  && fixture.replay.check === ADAPTIVE_V4_CHECK_COMMAND
  && fixture.preregistration_file_sha256 === PREREGISTRATION_FILE_SHA256
  && fixture.fixture_sha256 === BODY_SHA256
  && !fixtureText.includes("host_elapsed"));

check("the stored verdict is the pre-registered comparison, with the ratio above 1.0 available and a 2.0 bar not assumed",
  fixture.leverage_formula === LEVERAGE_FORMULA
  && fixture.success_condition === SUCCESS_CONDITION_V4
  && fixture.success_condition.includes("Leverage > 1.0")
  && !fixture.success_condition.includes("> 2")
  && fixture.verdict === decision.verdict
  && fixture.success.verdict === decision.verdict
  && fixture.success.met === (decision.verdict === "MET")
  && fixture.leverageRatio === decision.leverageRatio
  && fixture.success.leverageRatio === decision.leverageRatio
  && fixture.success.verifiedOutcomes_C === fixture.arms.C.verified_useful_outcomes
  && fixture.success.verifiedOutcomes_D === fixture.arms.D.verified_useful_outcomes
  && fixture.success.sequentialTotalOps_C === fixture.arms.C.sequential_total_operations
  && fixture.success.sequentialTotalOps_D === fixture.arms.D.sequential_total_operations
  && insufficient.verdict === "INSUFFICIENT_EVIDENCE"
  && insufficient.leverageRatio === null
  && fixture.suite.seeds.join(",") === [...FRESH_SEEDS].join(",")
  && preregParsed.fresh_seeds.join(",") === [...FRESH_SEEDS].join(",")
  && preregParsed.tasks.length === fixture.suite.tasks
  && fixture.suite.passes === 2);

const sumsOk = arms.every((arm) =>
  arm.sequential_total_operations === arm.base_operations + arm.verification_operations + arm.coordination_operations + arm.memory_store_operations + arm.memory_retrieve_operations + arm.memory_verify_operations
  && arm.early_half.sequential_operations + arm.late_half.sequential_operations === arm.sequential_total_operations
  && arm.early_half.tasks + arm.late_half.tasks === arm.tasks);
const probesOk = arms.every((arm) => arm.probes_rejected === arm.tasks && arm.tasks === fixture.suite.tasks);
check("every arm rejects every unverified probe and sequential totals include every counted operation",
  probesOk
  && sumsOk
  && fixture.arms.D.verified_useful_outcomes === fixture.arms.D.tasks
  && fixture.arms.D.verified_useful_outcomes >= fixture.arms.C.verified_useful_outcomes
  && fixture.arms.D.base_operations >= fixture.arms.C.base_operations
  && fixture.arms.A.memory === false
  && fixture.arms.B.memory === false
  && fixture.arms.C.memory === false
  && fixture.arms.D.memory === true
  && fixture.arms.A.memory_store_operations === 0
  && fixture.arms.C.memory_retrieve_operations === 0
  && fixture.arms.C.memory_verify_operations === 0);

const rowStore = fixture.arm_d_rows.reduce((sum, row) => sum + row.memoryStore, 0);
const rowRetrieve = fixture.arm_d_rows.reduce((sum, row) => sum + row.memoryRetrieve, 0);
const rowVerify = fixture.arm_d_rows.reduce((sum, row) => sum + row.memoryVerify, 0);
const seen = new Map<string, number>();
const causal: string[] = [];
fixture.arm_d_rows.forEach((row, index) => {
  const parts = row.base + row.verification + row.coordination + row.memoryStore + row.memoryRetrieve + row.memoryVerify;
  if (parts !== row.sequential) causal.push(`${row.taskId} sequential`);
  if (!row.probeRejected) causal.push(`${row.taskId} probe`);
  if (row.signature.includes("expectedBeneficialDepth") || row.signature.includes("reference")) causal.push(`${row.taskId} signature`);
  if (!(FRESH_SEEDS as readonly number[]).includes(row.seed)) causal.push(`${row.taskId} seed`);
  const prior = seen.get(row.signature);
  if (row.reused) {
    if (prior === undefined || prior >= index) causal.push(`${row.taskId} reuse without a prior record`);
    if (row.memoryVerify <= 0) causal.push(`${row.taskId} reuse without verify cost`);
    if (!row.verified) causal.push(`${row.taskId} reused an unverified outcome`);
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
const demonstration = demonstrateMemoryContract();
check("Arm D memory is causal, costs are in the sequential total, and unverified probes stay out of memory",
  causal.length === 0
  && fixture.arm_d_rows.length === fixture.suite.tasks
  && rowStore === fixture.arms.D.memory_store_operations
  && rowRetrieve === fixture.arms.D.memory_retrieve_operations
  && rowVerify === fixture.arms.D.memory_verify_operations
  && rowStore === fixture.memory.memory_store_operations
  && rowRetrieve === fixture.memory.memory_retrieve_operations
  && rowVerify === fixture.memory.memory_verify_operations
  && fixture.memory.reused_experience_count === fixture.arm_d_rows.filter((row) => row.reused).length
  && fixture.memory.stored_experience_count === fixture.arm_d_rows.filter((row) => row.stored).length
  && fixture.memory.stored_experience_count === seen.size
  && fixture.memory.fallback_count === fixture.arm_d_rows.filter((row) => row.fallback).length
  && fixture.memory.early_half_reused + fixture.memory.late_half_reused === fixture.memory.reused_experience_count
  && Object.values(fixture.memory_contract_demonstration).every((value) => value === true)
  && Object.values(demonstration).every((value) => value === true),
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
  "src/lib/capability/engine/tetrahedral/adaptive-v4-suite.ts",
  ADAPTIVE_V4_FIXTURE_PATH,
  ADAPTIVE_V4_PREREG_PATH,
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
  ...PRIOR_SEEDS,
  ...ADAPTIVE_V2_FRESH_SEEDS,
  ...ADAPTIVE_V3_FRESH_SEEDS,
  ...SUPERLINEAR_EXCLUDED_SEEDS,
  ...SUPERLINEAR_FRESH_SEEDS,
  9,
  13,
]);
check("fresh seeds have no prior occurrence outside the Adaptive v4 stream", seedHits.length === 0, seedHits.slice(0, 8).join(", "));
check("fresh seeds are outside the reserved and previously used set",
  FRESH_SEEDS.every((seed) => !reserved.has(seed)) && new Set(FRESH_SEEDS).size === FRESH_SEEDS.length);

const bench = read("src/lib/capability/engine/tetrahedral/adaptive-v4-benchmark.ts");
const memorySource = read("src/lib/capability/engine/tetrahedral/verified-memory.ts");
const between = (start: string, end: string) => bench.slice(bench.indexOf(start), bench.indexOf(end));
const runners = [
  between("function runAdaptiveTask", "function runFixed"),
  between("function runFixed", "function runAdaptiveArm"),
  between("function runAdaptiveArm", "function runVerifiedMemory"),
  between("function runVerifiedMemory", "function halfStats"),
].join("\n");
check("selection, execution, and memory do not read the beneficial-depth label",
  !memorySource.includes("expectedBeneficialDepth")
  && !runners.includes("expectedBeneficialDepth")
  && runners.includes("selectInitialDepthV3")
  && runners.includes("adjustDepthV3")
  && runners.includes("screenHit")
  && memorySource.includes("probeRejected !== true"));

const proof = read("src/app/workbench/compute-proof/page.tsx");
const universal = read("src/app/workbench/universal-improvement/page.tsx");
const section = read("src/components/capability/TetrahedralAdaptiveV4Section.tsx");
const diagram = read("src/components/capability/MultiscaleComputeHierarchy.tsx");
const superlinear = JSON.parse(read("fixtures/capability/superlinear-leverage-v1.json")) as { experiment: { verdict: string } };
check("both workbench pages show Adaptive v4 and keep the prior sections",
  universal.includes("<TetrahedralAdaptiveV4Section")
  && universal.includes("<GoverningRatiosSection")
  && universal.includes("<TetrahedralAdaptiveSection")
  && universal.includes("<TetrahedralLevel3Section")
  && universal.includes("<TetrahedralClusterSection")
  && universal.includes('id="governing-ratios"') === false
  && proof.includes('<TetrahedralAdaptiveV4Section variant="note"')
  && proof.includes("<TetrahedralAdaptiveV3Section")
  && proof.includes("<TetrahedralEfficiencySection")
  && proof.includes("<TetrahedralAdaptiveSection")
  && proof.includes("<TetrahedralLevel3Section")
  && proof.includes("<TetrahedralClusterSection")
  && proof.includes("<AdaptiveModelDiscovery")
  && proof.includes("<FeatureSelectedTransfer")
  && proof.includes("<GoverningRatiosSection")
  && section.includes("tetrahedral-adaptive-v4.json")
  && section.includes('id="adaptive-v4-verified-memory"')
  && section.includes("/workbench/universal-improvement#adaptive-v4-verified-memory")
  && section.includes("data-leverage-formula")
  && section.includes("Memory store")
  && section.includes("Early")
  && section.includes("needs real board")
  && section.includes("LOCKED, 0 of 5")
  && section.includes("No PHI")
  && section.includes("No clinical claims")
  && section.includes("NOT MET")
  && section.includes("INSUFFICIENT_EVIDENCE")
  && !section.includes("use client")
  && !section.includes("capability/engine")
  && diagram.includes("Conceptual hierarchy. The higher levels are proposed extensions, not all completed or performance-validated.")
  && superlinear.experiment.verdict === "NOT MET");

const tetraImport = /from\s+["'][^"']*capability\/engine\/tetrahedral|import\s*\(\s*["'][^"']*capability\/engine\/tetrahedral/;
const routeFile = /\/(page|route)\.(tsx|ts|jsx|js)$/;
const importers: string[] = [];
for (const rel of [...walk("src/app").filter((item) => routeFile.test(item)), ...walk("src/lib/level4")]) {
  if (tetraImport.test(read(rel))) importers.push(rel);
}
check("no production route or Level 4 file imports the tetrahedral engine", importers.length === 0, importers.join(", "));
check("engine barrels do not export the Adaptive v4 modules",
  !read("src/lib/capability/engine/index.ts").includes("adaptive-v4")
  && !read("src/lib/capability/engine/index.ts").includes("verified-memory")
  && !read("src/lib/capability/engine/tetrahedral/index.ts").includes("adaptive-v4")
  && !read("src/lib/capability/engine/tetrahedral/index.ts").includes("verified-memory"));

const tier = String.fromCharCode(76, 97, 121, 101, 114);
const tierWord = new RegExp(`\\b${tier}\\b`, "i");
const surfaces = [
  "src/lib/capability/engine/tetrahedral/verified-memory.ts",
  "src/lib/capability/engine/tetrahedral/adaptive-v4-suite.ts",
  "src/lib/capability/engine/tetrahedral/adaptive-v4-benchmark.ts",
  "src/lib/capability/engine/tetrahedral/cell.ts",
  "scripts/tetrahedral-adaptive-v4-benchmark.ts",
  "scripts/check-tetrahedral-adaptive-v4.ts",
  "src/components/capability/TetrahedralAdaptiveV4Section.tsx",
  "src/app/workbench/universal-improvement/page.tsx",
  "src/app/workbench/compute-proof/page.tsx",
  "package.json",
  ADAPTIVE_V4_FIXTURE_PATH,
  ADAPTIVE_V4_PREREG_PATH,
];
const tierHits: string[] = [];
for (const rel of surfaces) {
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line)) tierHits.push(`${rel}:${index + 1}`);
  });
}
check("forbidden tier word is absent from the Adaptive v4 surfaces", tierHits.length === 0, tierHits.slice(0, 12).join(", "));

const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package scripts are wired",
  pkg.scripts?.["tetrahedral:adaptive-v4-benchmark"]?.includes("scripts/tetrahedral-adaptive-v4-benchmark.ts") === true
  && pkg.scripts?.["check:tetrahedral-adaptive-v4"]?.includes("scripts/check-tetrahedral-adaptive-v4.ts") === true);

const untouched = [
  "src/lib/level4",
  "hw",
  "fixtures/capability/adaptive-compute-v03.json",
  "fixtures/capability/hybrid-addrw12-fix-v1.json",
  "fixtures/capability/tetrahedral-cell-v1.json",
  "fixtures/capability/tetrahedral-cluster-l2-v1.json",
  "fixtures/capability/tetrahedral-cluster-l3-v1.json",
  "fixtures/capability/tetrahedral-adaptive-v1.json",
  "fixtures/capability/tetrahedral-adaptive-v2.json",
  "fixtures/capability/tetrahedral-adaptive-v3.json",
  "fixtures/capability/tetrahedral-adaptive-v3-prereg.json",
  "fixtures/capability/superlinear-leverage-v1.json",
  "fixtures/capability/superlinear-leverage-v1-prereg.json",
];
const dirty = untouched.filter((rel) => execFileSync("git", ["diff", "--name-only", "origin/main", "--", rel], { cwd: root, encoding: "utf8" }).trim() !== "");
check("Level 4, RTL, and the frozen fixtures are untouched versus main", dirty.length === 0, dirty.join(", "));

if (failed) {
  console.log(`FAIL check-tetrahedral-adaptive-v4 (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-tetrahedral-adaptive-v4 (${n} checks)`);

/**
 * TEST ONLY. Level 3.1 stays an experimental software simulation.
 * It does not replace the fixed-depth benchmarks, the virtual chip, or a physical board.
 *
 * Run: npm run check:tetrahedral-adaptive-v2
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { FRESH_SEEDS, PRIOR_SEEDS, preregistrationBody } from "../src/lib/capability/engine/tetrahedral/adaptive-v2";
import { ADAPTIVE_V2_CHECK_COMMAND, ADAPTIVE_V2_CRITICAL_PATH_LABEL, ADAPTIVE_V2_FIXTURE_PATH, ADAPTIVE_V2_REPLAY_COMMAND, buildTetrahedralAdaptiveV2Fixture } from "../src/lib/capability/engine/tetrahedral/adaptive-v2-benchmark";
import { SOURCE_FIXTURE_SHA256, STATUS_LABEL } from "../src/lib/capability/engine/tetrahedral/benchmark";
import { sha256Text, stableJson } from "../src/lib/capability/engine/hash";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const sha = (text: string) => createHash("sha256").update(text).digest("hex");

const BODY_SHA256 = "52c8f3a155b1594cabaa09d05154b7098f65e3a9f68224cc0141094d9c274777";
const FILE_SHA256 = "eb5fb967fe5d7bed68a820e7c1f4e712b1bb26ed670353f6894b5b4959471ec0";
const PREREGISTRATION_SHA256 = "f9bedc6070c3500339bf126f5b6a2270da068cbcc9d0f57cf9a667eab998d485";

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

const built = buildTetrahedralAdaptiveV2Fixture(root);
const again = buildTetrahedralAdaptiveV2Fixture(root);
const fixtureText = read(ADAPTIVE_V2_FIXTURE_PATH);
check("replay is deterministic", built.text === again.text && built.hash === again.hash && built.preregistrationHash === again.preregistrationHash);
check("committed fixture matches the replay", fixtureText === built.text);
check("body, file, and preregistration hashes are the committed triple",
  built.hash === BODY_SHA256 && sha(fixtureText) === FILE_SHA256 && built.preregistrationHash === PREREGISTRATION_SHA256);
check("preregistration hash is the frozen spec, not the results",
  sha256Text(stableJson(preregistrationBody())) === PREREGISTRATION_SHA256
  && built.preregistrationHash === sha256Text(stableJson(preregistrationBody())));

type Column = {
  base_operations: number;
  verification_operations: number;
  coordination_operations: number;
  sequential_total_operations: number;
  modeled_parallel_critical_path_operations: number;
  verified_useful_outcomes: number;
  tasks: number;
  probes_rejected: number;
  selector_agreements: number;
  reference_output_agreements: number;
  sequential_operations_per_verified_useful_outcome: number;
  verified_useful_outcomes_per_1000_sequential_operations: number;
  critical_path_operations_per_verified_useful_outcome: number;
  final_E_prediction: number;
  final_E_verification: number;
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
  success: { verdict: string; met: boolean; fresh_verified_useful_outcomes: number; fresh_tasks: number };
  success_condition: string;
  v1_failure_diagnosis: { count: number; tasks: { workload: string; seed: number; addr_w: number; tokens: number; final_prediction: string; frozen_selector: string; final_probe_rejected: boolean }[] };
  coordination_reduction: {
    before: { coordination_operations: number; sequential_total_operations: number };
    after: { coordination_operations: number; evidence_messages: number };
    coordination_operations_removed: number;
    agreement_series_unchanged: boolean;
    probes_rejected: number;
    probes_rejected_of: number;
    base_operations_unchanged: boolean;
    verification_operations_unchanged: boolean;
  };
  fresh: {
    seeds: number[];
    tasks: number;
    bit_exact_resimulated: boolean;
    measured_best_remeasured: boolean;
    fixed_level_1: Column;
    fixed_level_2: Column;
    fixed_level_3: Column;
    fixed_level_3_1: Column;
    adaptive_v2: Column;
  };
  continuity: {
    seeds: number[];
    fixed_level_1: Column;
    fixed_level_2: Column;
    fixed_level_3: Column;
    fixed_level_3_1: Column;
    adaptive_v2: Column;
    adaptive_v1: { verified_useful_outcomes: number; sequential_total_operations: number; tasks: number };
  };
  traces: { fresh: { seed: number; final: { probe_rejected: boolean; verified_useful: boolean } }[]; continuity: { seed: number; final: { probe_rejected: boolean } }[] };
  replay: { command: string; check: string };
  software_host_timing: { stored: boolean };
  virtual_chip: { fresh_suite_wall_us: null; continuity_suite_wall_us_6: number; unit: string };
};

const freshColumns = [fixture.fresh.fixed_level_1, fixture.fresh.fixed_level_2, fixture.fresh.fixed_level_3, fixture.fresh.fixed_level_3_1, fixture.fresh.adaptive_v2];
const ratio = fixture.fresh.adaptive_v2.sequential_operations_per_verified_useful_outcome;
const level2Ratio = fixture.fresh.fixed_level_2.sequential_operations_per_verified_useful_outcome;

check("status, units, and the locked gate stay in place",
  fixture.status === STATUS_LABEL
  && fixture.critical_path_label === ADAPTIVE_V2_CRITICAL_PATH_LABEL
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
  && fixture.replay.command === ADAPTIVE_V2_REPLAY_COMMAND
  && fixture.replay.check === ADAPTIVE_V2_CHECK_COMMAND
  && !fixtureText.includes("host_elapsed"));

check("the four Adaptive v1 misses are the sustained tasks and their probes were still rejected",
  fixture.v1_failure_diagnosis.count === 4
  && fixture.v1_failure_diagnosis.tasks.length === 4
  && fixture.v1_failure_diagnosis.tasks.every((task) => task.workload === "sustained" && (task.seed === 53 || task.seed === 59) && task.frozen_selector === "hybrid" && task.final_prediction === "n4-full-scan" && task.final_probe_rejected && (task.tokens === 2048 || task.tokens === 8192)));

check("Level 3.1 cuts coordination and still rejects every unverified probe",
  fixture.coordination_reduction.before.coordination_operations === 34224
  && fixture.coordination_reduction.before.sequential_total_operations === 70300
  && fixture.coordination_reduction.after.coordination_operations < 34224
  && fixture.coordination_reduction.coordination_operations_removed === 34224 - fixture.coordination_reduction.after.coordination_operations
  && fixture.coordination_reduction.agreement_series_unchanged === true
  && fixture.coordination_reduction.base_operations_unchanged === true
  && fixture.coordination_reduction.verification_operations_unchanged === true
  && fixture.coordination_reduction.probes_rejected === fixture.coordination_reduction.probes_rejected_of
  && fixture.coordination_reduction.after.evidence_messages > 0
  && fixture.continuity.fixed_level_3_1.verified_useful_outcomes === 20
  && fixture.continuity.fixed_level_3.verified_useful_outcomes === 20);

check("continuity fixed depths match the published operation totals",
  fixture.continuity.seeds.join(",") === "53,59"
  && fixture.continuity.fixed_level_1.sequential_total_operations === 34446
  && fixture.continuity.fixed_level_2.sequential_total_operations === 42612
  && fixture.continuity.fixed_level_3.sequential_total_operations === 70300
  && fixture.continuity.fixed_level_3.coordination_operations === 34224
  && fixture.continuity.adaptive_v1.verified_useful_outcomes === 16
  && fixture.continuity.adaptive_v1.tasks === 20
  && fixture.continuity.adaptive_v1.sequential_total_operations === 67200
  && fixture.continuity.adaptive_v2.verified_useful_outcomes === 20
  && fixture.continuity.adaptive_v2.probes_rejected === 20);

check("fresh seeds are untouched and every probe on the fresh suite is rejected",
  fixture.fresh.seeds.join(",") === [...FRESH_SEEDS].join(",")
  && fixture.fresh.tasks === 30
  && fixture.fresh.bit_exact_resimulated === false
  && fixture.fresh.measured_best_remeasured === false
  && FRESH_SEEDS.every((seed) => !(PRIOR_SEEDS as readonly number[]).includes(seed))
  && freshColumns.every((column) => column.tasks === 30 && column.probes_rejected === 30 && column.verified_useful_outcomes === 30 && column.selector_agreements === 30 && column.reference_output_agreements === 30)
  && fixture.traces.fresh.length === 30
  && fixture.traces.fresh.every((trace) => (FRESH_SEEDS as readonly number[]).includes(trace.seed) && trace.final.probe_rejected && trace.final.verified_useful)
  && fixture.traces.continuity.every((trace) => trace.final.probe_rejected && (trace.seed === 53 || trace.seed === 59))
  && fixture.virtual_chip.fresh_suite_wall_us === null
  && fixture.virtual_chip.unit === "hardware-simulation microseconds"
  && fixture.virtual_chip.continuity_suite_wall_us_6 === 2305.627154);

check("the stored verdict matches the pre-registered comparison",
  fixture.success.verdict === "MET"
  && fixture.success.met === true
  && fixture.success.fresh_verified_useful_outcomes === 30
  && fixture.success.fresh_tasks === 30
  && ratio < level2Ratio
  && freshColumns.every((column) => column.sequential_total_operations === column.base_operations + column.verification_operations + column.coordination_operations)
  && Math.abs(ratio - fixture.fresh.adaptive_v2.sequential_total_operations / 30) < 1e-6
  && Math.abs(level2Ratio - fixture.fresh.fixed_level_2.sequential_total_operations / 30) < 1e-6);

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

const seedHits: string[] = [];
const excluded = new Set([ADAPTIVE_V2_FIXTURE_PATH]);
for (const rel of [...walk("fixtures"), ...walk("scripts")]) {
  if (excluded.has(rel)) continue;
  if (!rel.endsWith(".ts") && !rel.endsWith(".tsx") && !rel.endsWith(".json") && !rel.endsWith(".js") && !rel.endsWith(".mjs") && !rel.endsWith(".md")) continue;
  const text = read(rel);
  for (const seed of FRESH_SEEDS) {
    if (new RegExp(`\\b${seed}\\b`).test(text)) seedHits.push(`${rel} contains ${seed}`);
  }
}
check("fresh seeds have no prior occurrence in fixtures or scripts", seedHits.length === 0, seedHits.slice(0, 8).join(", "));

const proof = read("src/app/workbench/compute-proof/page.tsx");
const section = read("src/components/capability/TetrahedralEfficiencySection.tsx");
const diagram = read("src/components/capability/MultiscaleComputeHierarchy.tsx");
check("compute-proof keeps the prior sections and shows Level 3.1",
  proof.includes("<TetrahedralEfficiencySection")
  && proof.includes("<TetrahedralAdaptiveSection")
  && proof.includes("<TetrahedralLevel3Section")
  && proof.includes("<TetrahedralClusterSection")
  && proof.includes("<AdaptiveModelDiscovery")
  && proof.includes("<FeatureSelectedTransfer")
  && diagram.includes("Conceptual hierarchy. The higher levels are proposed extensions, not all completed or performance-validated.")
  && section.includes("needs real board")
  && section.includes("LOCKED, 0 of 5")
  && section.includes("No PHI")
  && section.includes("No clinical claims")
  && section.includes("Sequential ops per verified useful outcome")
  && !section.includes("use client"));

const tetraImport = /from\s+["'][^"']*capability\/engine\/tetrahedral|import\s*\(\s*["'][^"']*capability\/engine\/tetrahedral/;
const routeFile = /\/(page|route)\.(tsx|ts|jsx|js)$/;
const importers: string[] = [];
for (const rel of [...walk("src/app").filter((item) => routeFile.test(item)), ...walk("src/lib/level4")]) {
  if (tetraImport.test(read(rel))) importers.push(rel);
}
check("no production route or Level 4 file imports the tetrahedral engine", importers.length === 0, importers.join(", "));

const tier = String.fromCharCode(76, 97, 121, 101, 114);
const tierWord = new RegExp(`\\b${tier}\\b`, "i");
const surfaces = [
  "src/lib/capability/engine/tetrahedral/adaptive-v2.ts",
  "src/lib/capability/engine/tetrahedral/adaptive-v2-benchmark.ts",
  "src/lib/capability/engine/tetrahedral/coordination-machine.ts",
  "scripts/tetrahedral-adaptive-v2-benchmark.ts",
  "scripts/check-tetrahedral-adaptive-v2.ts",
  "src/components/capability/TetrahedralEfficiencySection.tsx",
  "src/app/workbench/compute-proof/page.tsx",
  ADAPTIVE_V2_FIXTURE_PATH,
];
const tierHits: string[] = [];
for (const rel of surfaces) {
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line)) tierHits.push(`${rel}:${index + 1}`);
  });
}
check("forbidden tier word is absent from the Level 3.1 surfaces", tierHits.length === 0, tierHits.slice(0, 12).join(", "));

const untouched = [
  "src/lib/level4",
  "hw",
  "fixtures/capability/adaptive-compute-v03.json",
  "fixtures/capability/hybrid-addrw12-fix-v1.json",
  "fixtures/capability/tetrahedral-cell-v1.json",
  "fixtures/capability/tetrahedral-cluster-l2-v1.json",
  "fixtures/capability/tetrahedral-cluster-l3-v1.json",
  "fixtures/capability/tetrahedral-adaptive-v1.json",
];
const dirty = untouched.filter((rel) => execFileSync("git", ["diff", "--name-only", "origin/main", "--", rel], { cwd: root, encoding: "utf8" }).trim() !== "");
check("Level 4, RTL, and the frozen fixtures are untouched versus main", dirty.length === 0, dirty.join(", "));
check("the held-out source hash is still the committed v0.3 file", SOURCE_FIXTURE_SHA256 === "8f2674c5b9a966799a2c90f37edde5c1c3685a958c47101ef7aaa96c716fafcf");

if (failed) {
  console.log(`FAIL check-tetrahedral-adaptive-v2 (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-tetrahedral-adaptive-v2 (${n} checks)`);

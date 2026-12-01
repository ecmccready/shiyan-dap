/**
 * TEST ONLY. Adaptive v3 stays an experimental software simulation.
 * It does not replace the fixed-depth benchmarks, the virtual chip, or a physical board.
 *
 * Run: npm run check:tetrahedral-adaptive-v3
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { preregistrationPolicy } from "../src/lib/capability/engine/tetrahedral/adaptive-v3";
import { ADAPTIVE_V3_CHECK_COMMAND, ADAPTIVE_V3_CRITICAL_PATH_LABEL, ADAPTIVE_V3_FIXTURE_PATH, ADAPTIVE_V3_PREREG_PATH, ADAPTIVE_V3_REPLAY_COMMAND, buildTetrahedralAdaptiveV3Fixture } from "../src/lib/capability/engine/tetrahedral/adaptive-v3-benchmark";
import { STATUS_LABEL } from "../src/lib/capability/engine/tetrahedral/benchmark";
import { FRESH_SEEDS as PRIOR_FRESH_SEEDS, PRIOR_SEEDS } from "../src/lib/capability/engine/tetrahedral/adaptive-v2";
import { FRESH_SEEDS } from "../src/lib/capability/engine/tetrahedral/regime-suite";
import { sha256Text, stableJson } from "../src/lib/capability/engine/hash";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const sha = (text: string) => createHash("sha256").update(text).digest("hex");

const BODY_SHA256 = "f6d634025eae26885f67dee74d787b09238f154f47d3f36e6f480f9e8349b785";
const FILE_SHA256 = "81df4285abfa6cf7c00fba1b95d118081e97c2e864fe9c723a90192229de0609";
const PREREGISTRATION_SHA256 = "910b779a008844365d758be48c7631c23cd0c95fd999bae135547d19742ed9b1";
const RESERVED = [...PRIOR_SEEDS, ...PRIOR_FRESH_SEEDS];

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

const built = buildTetrahedralAdaptiveV3Fixture();
const again = buildTetrahedralAdaptiveV3Fixture();
const fixtureText = read(ADAPTIVE_V3_FIXTURE_PATH);
const preregText = read(ADAPTIVE_V3_PREREG_PATH);
check("replay is deterministic", built.text === again.text && built.hash === again.hash && built.preregHash === again.preregHash);
check("committed fixture and preregistration match the replay", fixtureText === built.text && preregText === built.preregText);
check("body, file, and preregistration hashes are the committed triple",
  built.hash === BODY_SHA256 && sha(fixtureText) === FILE_SHA256 && built.preregHash === PREREGISTRATION_SHA256);

const preregParsed = JSON.parse(preregText) as { preregistrationHash: string; policy: ReturnType<typeof preregistrationPolicy>; fresh_seeds: number[] };
const preregBody = JSON.parse(preregText) as Record<string, unknown>;
delete preregBody.preregistrationHash;
check("preregistration hash is the frozen spec, not the results",
  sha256Text(stableJson(preregBody)) === PREREGISTRATION_SHA256
  && preregParsed.preregistrationHash === PREREGISTRATION_SHA256
  && stableJson(preregParsed.policy) === stableJson(preregistrationPolicy()));

type Column = {
  base_operations: number;
  verification_operations: number;
  coordination_operations: number;
  sequential_total_operations: number;
  verified_useful_outcomes: number;
  tasks: number;
  probes_rejected: number;
  sequential_operations_per_verified_useful_outcome: number;
  verified_useful_outcomes_per_1000_sequential_operations: number;
  by_regime: Record<string, { tasks: number; verified_useful_outcomes: number }>;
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
  fixed_level_1: Column;
  fixed_level_2: Column;
  fixed_level_3: Column;
  adaptive_v3: Column;
  distribution: { aligned_with_beneficial_depth: number; tasks: number; actions: { hold: number; expand: number; contract: number } };
  traces: { seed: number; probeRejected: boolean; verifiedSuccess: boolean; finalL: number }[];
  replay: { command: string; check: string };
  software_host_timing: { stored: boolean };
  demonstrations: { name: string; action: string }[];
};

const columns = [fixture.fixed_level_1, fixture.fixed_level_2, fixture.fixed_level_3, fixture.adaptive_v3];
check("status, units, and the locked gate stay in place",
  fixture.status === STATUS_LABEL
  && fixture.critical_path_label === ADAPTIVE_V3_CRITICAL_PATH_LABEL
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
  && fixture.replay.command === ADAPTIVE_V3_REPLAY_COMMAND
  && fixture.replay.check === ADAPTIVE_V3_CHECK_COMMAND
  && !fixtureText.includes("host_elapsed"));

const adaptiveRatio = fixture.adaptive_v3.sequential_operations_per_verified_useful_outcome;
const adaptivePerThousand = fixture.adaptive_v3.verified_useful_outcomes_per_1000_sequential_operations;
check("every runner rejects every unverified probe and the stored verdict matches the ratios",
  fixture.success.verdict === "MET"
  && fixture.success.met === true
  && fixture.success.fresh_verified_useful_outcomes === fixture.adaptive_v3.tasks
  && fixture.adaptive_v3.verified_useful_outcomes === fixture.adaptive_v3.tasks
  && columns.every((column) => column.probes_rejected === column.tasks && column.tasks === fixture.adaptive_v3.tasks)
  && columns.every((column) => column.sequential_total_operations === column.base_operations + column.verification_operations + column.coordination_operations)
  && fixture.adaptive_v3.verified_useful_outcomes >= fixture.fixed_level_1.verified_useful_outcomes
  && fixture.adaptive_v3.verified_useful_outcomes >= fixture.fixed_level_2.verified_useful_outcomes
  && fixture.adaptive_v3.verified_useful_outcomes >= fixture.fixed_level_3.verified_useful_outcomes
  && adaptiveRatio < fixture.fixed_level_1.sequential_operations_per_verified_useful_outcome
  && adaptiveRatio < fixture.fixed_level_2.sequential_operations_per_verified_useful_outcome
  && adaptiveRatio < fixture.fixed_level_3.sequential_operations_per_verified_useful_outcome
  && adaptivePerThousand > fixture.fixed_level_1.verified_useful_outcomes_per_1000_sequential_operations
  && adaptivePerThousand > fixture.fixed_level_2.verified_useful_outcomes_per_1000_sequential_operations
  && adaptivePerThousand > fixture.fixed_level_3.verified_useful_outcomes_per_1000_sequential_operations
  && fixture.fixed_level_1.by_regime["level2-beneficial"]?.verified_useful_outcomes === 0
  && fixture.fixed_level_1.by_regime["level3-beneficial"]?.verified_useful_outcomes === 0
  && fixture.fixed_level_2.by_regime["level3-beneficial"]?.verified_useful_outcomes === 0
  && fixture.fixed_level_3.by_regime["level3-beneficial"]?.verified_useful_outcomes === fixture.fixed_level_3.by_regime["level3-beneficial"]?.tasks
  && fixture.distribution.aligned_with_beneficial_depth === fixture.distribution.tasks
  && fixture.traces.length === fixture.adaptive_v3.tasks
  && fixture.traces.every((trace) => trace.probeRejected && trace.verifiedSuccess && (FRESH_SEEDS as readonly number[]).includes(trace.seed)));

check("the policy demonstrations still expand, contract, and reject an unverified probe",
  fixture.demonstrations.some((item) => item.action === "expand")
  && fixture.demonstrations.some((item) => item.action === "contract")
  && fixture.demonstrations.some((item) => item.name === "unverified-probe-rejected" && item.action === "expand"));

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
const excluded = new Set([ADAPTIVE_V3_FIXTURE_PATH, ADAPTIVE_V3_PREREG_PATH]);
for (const rel of [...walk("fixtures"), ...walk("scripts")]) {
  if (excluded.has(rel)) continue;
  if (!rel.endsWith(".ts") && !rel.endsWith(".tsx") && !rel.endsWith(".json") && !rel.endsWith(".js") && !rel.endsWith(".mjs") && !rel.endsWith(".md")) continue;
  const text = read(rel);
  for (const seed of FRESH_SEEDS) {
    if (new RegExp(`(?<![0-9.])${seed}(?![0-9.])`).test(text)) seedHits.push(`${rel} contains ${seed}`);
  }
}
check("fresh seeds have no prior occurrence in fixtures or scripts", seedHits.length === 0, seedHits.slice(0, 8).join(", "));
check("fresh seeds are outside the reserved and previously used set",
  FRESH_SEEDS.every((seed) => !(RESERVED as readonly number[]).includes(seed)) && new Set(FRESH_SEEDS).size === FRESH_SEEDS.length);

const selectorSources = [
  "src/lib/capability/engine/tetrahedral/adaptive-v3.ts",
  "src/lib/capability/engine/tetrahedral/regime-runner.ts",
];
const leaks = selectorSources.filter((rel) => read(rel).includes("expectedBeneficialDepth"));
check("Adaptive v3 selection and execution do not read the beneficial-depth label", leaks.length === 0, leaks.join(", "));
const adaptiveSource = read("src/lib/capability/engine/tetrahedral/adaptive-v3-benchmark.ts");
const adaptiveFn = adaptiveSource.slice(adaptiveSource.indexOf("function runAdaptive"), adaptiveSource.indexOf("function countDepths"));
check("the adaptive runner does not consult the beneficial-depth label while deciding",
  !adaptiveFn.includes("expectedBeneficialDepth")
  && adaptiveFn.includes("selectInitialDepthV3")
  && adaptiveFn.includes("adjustDepthV3")
  && !read("src/lib/capability/engine/tetrahedral/regime-runner.ts").includes("if (depth <"));

const proof = read("src/app/workbench/compute-proof/page.tsx");
const section = read("src/components/capability/TetrahedralAdaptiveV3Section.tsx");
const diagram = read("src/components/capability/MultiscaleComputeHierarchy.tsx");
check("compute-proof keeps the prior sections and shows Adaptive v3",
  proof.includes("<TetrahedralAdaptiveV3Section")
  && proof.includes("<TetrahedralEfficiencySection")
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
  && section.includes("Success condition")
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
  "src/lib/capability/engine/tetrahedral/adaptive-v3.ts",
  "src/lib/capability/engine/tetrahedral/adaptive-v3-benchmark.ts",
  "src/lib/capability/engine/tetrahedral/regime-runner.ts",
  "src/lib/capability/engine/tetrahedral/regime-suite.ts",
  "scripts/tetrahedral-adaptive-v3-benchmark.ts",
  "scripts/check-tetrahedral-adaptive-v3.ts",
  "src/components/capability/TetrahedralAdaptiveV3Section.tsx",
  "src/app/workbench/compute-proof/page.tsx",
  ADAPTIVE_V3_FIXTURE_PATH,
  ADAPTIVE_V3_PREREG_PATH,
];
const tierHits: string[] = [];
for (const rel of surfaces) {
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line)) tierHits.push(`${rel}:${index + 1}`);
  });
}
check("forbidden tier word is absent from the Adaptive v3 surfaces", tierHits.length === 0, tierHits.slice(0, 12).join(", "));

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
];
const dirty = untouched.filter((rel) => execFileSync("git", ["diff", "--name-only", "origin/main", "--", rel], { cwd: root, encoding: "utf8" }).trim() !== "");
check("Level 4, RTL, and the frozen fixtures are untouched versus main", dirty.length === 0, dirty.join(", "));

if (failed) {
  console.log(`FAIL check-tetrahedral-adaptive-v3 (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-tetrahedral-adaptive-v3 (${n} checks)`);

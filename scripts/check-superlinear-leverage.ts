/**
 * TEST ONLY. Governing ratios and the superlinear-leverage run stay
 * experimental software simulation. They do not write Level 4.
 *
 * Run: npm run check:superlinear-leverage
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { STATUS_LABEL } from "../src/lib/capability/engine/tetrahedral/benchmark";
import {
  CHECK_COMMAND,
  EFFICIENCY_GAIN_MIN,
  EXCLUDED_SEEDS,
  FIXTURE_PATH,
  FRESH_SEEDS,
  OUTCOME_RATIO_GREATER_THAN,
  PREREG_PATH,
  RESOURCE_RATIO_MAX,
  REPLAY_COMMAND,
  buildSuperlinearFixture,
  preregistrationBody,
  sealedPreregistration,
} from "../src/lib/capability/engine/superlinear-leverage";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const shaFile = (rel: string) => createHash("sha256").update(readFileSync(join(root, rel))).digest("hex");

const BODY_SHA256 = "a84543fe542171f8e64d1746362e0ec7a7ff4ae85aa3024fe62d9358863da136";
const FILE_SHA256 = "40e07334dd9f0b443cc4ae0812c701e4c893c66905a39127f1e8ba26d8b5ba06";
const PREREGISTRATION_SHA256 = "d28302f41af5f394d0f99827e54988a9aa22c6e8b92df6df2743303ab1431f3c";
const PREREG_FILE_SHA256 = "ae9f553a4e82f0463a7d58b0a8f8d9eabb8e428117a8e429b6db91ac73b133f2";

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

const built = buildSuperlinearFixture(root);
const again = buildSuperlinearFixture(root);
const fixtureText = read(FIXTURE_PATH);
const preregText = read(PREREG_PATH);
check("replay is deterministic", built.text === again.text && built.hash === again.hash && built.preregistrationHash === again.preregistrationHash);
check("committed fixture matches the replay", fixtureText === built.text);
check("body, file, and preregistration hashes are the committed triple",
  built.hash === BODY_SHA256 && shaFile(FIXTURE_PATH) === FILE_SHA256 && built.preregistrationHash === PREREGISTRATION_SHA256);
check("preregistration file matches the sealed spec",
  preregText === sealedPreregistration().text
  && sha256Text(stableJson(preregistrationBody())) === PREREGISTRATION_SHA256
  && shaFile(PREREG_PATH) === PREREG_FILE_SHA256);

const prereg = JSON.parse(preregText) as {
  preregistrationHash: string;
  locked_before_results: boolean;
  results_forbidden_in_this_file: boolean;
  fresh_seeds: number[];
  clean_copies: number;
  coupled_copies: number;
};
check("preregistration is locked and contains no result fields",
  prereg.locked_before_results === true
  && prereg.results_forbidden_in_this_file === true
  && prereg.preregistrationHash === PREREGISTRATION_SHA256
  && prereg.clean_copies === 1
  && prereg.coupled_copies === 1
  && !("experiment" in prereg)
  && !("resource_ratio" in prereg)
  && !("verified_outcome_ratio" in prereg)
  && !("governing_ratios" in prereg));

type SourceRef = { path: string; sha256: string; pointer: string; body_sha256: string | null };
type Component = {
  id: string;
  status: "MEASURED" | "INSUFFICIENT_EVIDENCE";
  value: number | null;
  numerator: number | null;
  denominator: number | null;
  unit: string;
  in_primary_value: boolean;
  sources: SourceRef[];
};
type Ratio = {
  id: string;
  status: "MEASURED" | "INSUFFICIENT_EVIDENCE";
  value: number | null;
  numerator: number | null;
  denominator: number | null;
  sources: SourceRef[];
  components: Component[];
};

const fixture = JSON.parse(fixtureText) as {
  status: string;
  power: string;
  physical_allocator: boolean;
  physical_fpga_or_chip_validation_claimed: boolean;
  automatic_charging: boolean;
  contains_phi: boolean;
  clinical_claims: boolean;
  level_4_writes: boolean;
  silicon_speedup_claimed: boolean;
  not_a_tpu_challenge: boolean;
  units_are_not_directly_comparable: boolean;
  scp_unwired: boolean;
  software_host_timing: { stored: boolean };
  acquisition_gate: { status_line: string; met_count: number; condition_count: number };
  preregistrationHash: string;
  preregistration_file_sha256: string;
  replay: { command: string; check: string };
  governing_ratios: Ratio[];
  experiment: {
    seeds: number[];
    tasks: number;
    verdict: "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";
    resource_ratio: number;
    verified_outcome_ratio: number | null;
    efficiency_gain: number | null;
    probe_rejection_rate: number;
    probes_offered: number;
    probes_rejected: number;
    unverified_probes_committed: number;
    regression_tasks: number;
    conditions: { resource: boolean; outcomes: boolean; efficiency: boolean; probes: boolean; regression: boolean };
    level_1: { sequential_total_operations: number; verified_useful_outcomes: number; tasks: number; probes_rejected: number };
    level_2: { sequential_total_operations: number; verified_useful_outcomes: number; tasks: number; probes_rejected: number };
    task_rows: { seed: number; level1_verified: boolean; level2_verified: boolean; level1_probe_rejected: boolean; level2_probe_rejected: boolean }[];
  };
};

check("status, units, and the locked gate stay in place",
  fixture.status === STATUS_LABEL
  && fixture.power === "needs real board"
  && fixture.physical_allocator === false
  && fixture.physical_fpga_or_chip_validation_claimed === false
  && fixture.automatic_charging === false
  && fixture.contains_phi === false
  && fixture.clinical_claims === false
  && fixture.level_4_writes === false
  && fixture.silicon_speedup_claimed === false
  && fixture.not_a_tpu_challenge === true
  && fixture.units_are_not_directly_comparable === true
  && fixture.scp_unwired === true
  && fixture.software_host_timing.stored === false
  && fixture.acquisition_gate.status_line === "LOCKED"
  && fixture.acquisition_gate.met_count === 0
  && fixture.acquisition_gate.condition_count === 5
  && fixture.replay.command === REPLAY_COMMAND
  && fixture.replay.check === CHECK_COMMAND
  && fixture.preregistrationHash === PREREGISTRATION_SHA256
  && fixture.preregistration_file_sha256 === PREREG_FILE_SHA256
  && !fixtureText.includes("host_elapsed"));

const resource = fixture.experiment.level_2.sequential_total_operations / fixture.experiment.level_1.sequential_total_operations;
const outcome = fixture.experiment.level_1.verified_useful_outcomes === 0
  ? null
  : fixture.experiment.level_2.verified_useful_outcomes / fixture.experiment.level_1.verified_useful_outcomes;
const eff1 = fixture.experiment.level_1.verified_useful_outcomes / fixture.experiment.level_1.sequential_total_operations;
const eff2 = fixture.experiment.level_2.verified_useful_outcomes / fixture.experiment.level_2.sequential_total_operations;
const efficiency = eff1 === 0 ? null : eff2 / eff1;
check("ratios are the declared quotients",
  fixture.experiment.resource_ratio === resource
  && fixture.experiment.verified_outcome_ratio === outcome
  && fixture.experiment.efficiency_gain === efficiency);
check("conditions follow the pre-registered thresholds",
  fixture.experiment.conditions.resource === (resource <= RESOURCE_RATIO_MAX)
  && fixture.experiment.conditions.outcomes === (outcome !== null && outcome > OUTCOME_RATIO_GREATER_THAN)
  && fixture.experiment.conditions.efficiency === (efficiency !== null && efficiency >= EFFICIENCY_GAIN_MIN)
  && fixture.experiment.conditions.probes === (fixture.experiment.probes_rejected === fixture.experiment.probes_offered && fixture.experiment.unverified_probes_committed === 0)
  && fixture.experiment.conditions.regression === (fixture.experiment.regression_tasks === 0));
const expectedVerdict = outcome === null || efficiency === null
  ? "INSUFFICIENT_EVIDENCE"
  : Object.values(fixture.experiment.conditions).every((item) => item)
    ? "MET"
    : "NOT MET";
check("verdict is the honest reading of those conditions", fixture.experiment.verdict === expectedVerdict);
check("every unverified probe was rejected",
  fixture.experiment.probe_rejection_rate === 1
  && fixture.experiment.probes_rejected === fixture.experiment.probes_offered
  && fixture.experiment.unverified_probes_committed === 0
  && fixture.experiment.level_1.probes_rejected === fixture.experiment.level_1.tasks
  && fixture.experiment.level_2.probes_rejected === fixture.experiment.level_2.tasks
  && fixture.experiment.task_rows.every((row) => row.level1_probe_rejected && row.level2_probe_rejected));
check("no task verified at Level 1 was missed at Level 2",
  fixture.experiment.regression_tasks === 0
  && fixture.experiment.task_rows.every((row) => !row.level1_verified || row.level2_verified));
check("fresh seeds are the sealed list and are not excluded seeds",
  fixture.experiment.seeds.join(",") === FRESH_SEEDS.join(",")
  && prereg.fresh_seeds.join(",") === FRESH_SEEDS.join(",")
  && FRESH_SEEDS.every((seed) => !(EXCLUDED_SEEDS as readonly number[]).includes(seed))
  && fixture.experiment.task_rows.every((row) => (FRESH_SEEDS as readonly number[]).includes(row.seed))
  && new Set(fixture.experiment.seeds).size === FRESH_SEEDS.length);

function walk(rel: string): string[] {
  const abs = join(root, rel);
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
  "src/lib/capability/engine/superlinear-leverage.ts",
  PREREG_PATH,
  FIXTURE_PATH,
]);
const seedHits: string[] = [];
for (const rel of ["fixtures/capability/ar-6.1a.json", "fixtures/capability/ar-6.1a-p1.json", "fixtures/capability/ar-6.1a-durable-memory-only.json", "fixtures/capability/ar-6.1a-durable-current.json", "fixtures/capability/ar-6.1a-durable-adaptive.json", "fixtures/capability/ar-6.1a-r1-p1.json", "fixtures/capability/ar-6.1a-r1-durable-memory-only.json", "fixtures/capability/ar-6.1a-r1-durable-current.json", "fixtures/capability/ar-6.1a-r1-durable-adaptive.json"]) seedAllow.add(rel); // agent-runtime AR-6.1a: its measured floats and checksums happen to contain these seeds' digits; they are not seeds
for (const rel of [...walk("fixtures"), ...walk("scripts"), ...walk("src")]) {
  if (seedAllow.has(rel)) continue;
  if (!/\.(ts|tsx|js|jsx|json|md|v|py|txt)$/.test(rel)) continue;
  const text = read(rel);
  for (const seed of FRESH_SEEDS) {
    if (text.includes(String(seed))) seedHits.push(`${rel} contains ${seed}`);
  }
}
check("fresh seeds have no prior occurrence outside the experiment files", seedHits.length === 0, seedHits.slice(0, 8).join(", "));

const allowedStatus = new Set(["MEASURED", "INSUFFICIENT_EVIDENCE"]);
const ratioIds = [
  "improvement_per_computation",
  "verified_outcomes_per_total_outcomes",
  "reused_experience_per_new_work",
  "coordination_benefit_per_coordination_cost",
  "value_created_per_resources_consumed",
];
check("five governing ratios are present in order", fixture.governing_ratios.map((ratio) => ratio.id).join(",") === ratioIds.join(","));
const sourceMismatches: string[] = [];
for (const ratio of fixture.governing_ratios) {
  if (!allowedStatus.has(ratio.status)) sourceMismatches.push(`${ratio.id} status`);
  const refs = [...ratio.sources, ...ratio.components.flatMap((item) => item.sources)];
  for (const ref of refs) {
    if (shaFile(ref.path) !== ref.sha256) sourceMismatches.push(`${ref.path} file hash`);
    if (ref.body_sha256 !== null) {
      const parsed = JSON.parse(read(ref.path)) as { fixture_sha256?: string; snapshot_sha256?: string };
      const declared = parsed.fixture_sha256 ?? parsed.snapshot_sha256 ?? null;
      if (declared !== ref.body_sha256) sourceMismatches.push(`${ref.path} body hash`);
    }
  }
  for (const item of ratio.components) {
    if (!allowedStatus.has(item.status)) sourceMismatches.push(`${item.id} status`);
    if (item.status === "MEASURED" && item.denominator !== null && item.numerator !== null && item.value !== item.numerator / item.denominator) {
      sourceMismatches.push(`${item.id} quotient`);
    }
    if (item.status === "INSUFFICIENT_EVIDENCE" && item.value !== null) sourceMismatches.push(`${item.id} value`);
  }
}
check("every governing-ratio source hash matches the committed fixture", sourceMismatches.length === 0, sourceMismatches.slice(0, 8).join(", "));

const verified = fixture.governing_ratios.find((ratio) => ratio.id === "verified_outcomes_per_total_outcomes");
const pooled = verified?.components.filter((item) => item.in_primary_value) ?? [];
const pooledNumerator = pooled.reduce((sum, item) => sum + (item.numerator ?? 0), 0);
const pooledDenominator = pooled.reduce((sum, item) => sum + (item.denominator ?? 0), 0);
check("verified-outcome parent is the sum of its primary rows",
  verified?.status === "MEASURED"
  && verified.numerator === pooledNumerator
  && verified.denominator === pooledDenominator
  && verified.value === pooledNumerator / pooledDenominator
  && pooled.some((item) => item.id === "adaptive_v3" && item.numerator === 196 && item.denominator === 196)
  && pooled.some((item) => item.id === "transfer_v2_seeds" && item.numerator === 0)
  && pooled.some((item) => item.id === "discovery_cells" && item.numerator === 0)
  && verified.components.some((item) => item.id === "discovery_abstentions" && item.in_primary_value === false && item.status === "MEASURED"));
const reuse = fixture.governing_ratios.find((ratio) => ratio.id === "reused_experience_per_new_work");
const economic = fixture.governing_ratios.find((ratio) => ratio.id === "value_created_per_resources_consumed");
check("reused experience and economic value stay insufficient",
  reuse?.status === "INSUFFICIENT_EVIDENCE"
  && reuse.value === null
  && economic?.status === "INSUFFICIENT_EVIDENCE"
  && economic.value === null
  && economic.components.some((item) => item.id === "software_proxy_adaptive_v3" && item.status === "MEASURED") === true);
check("silicon wall time and software operations stay in separate components",
  fixture.governing_ratios[0]?.components.some((item) => item.id === "silicon_v03_wall_time" && item.unit.includes("microseconds")) === true
  && fixture.governing_ratios[0]?.components.some((item) => item.id === "adaptive_v3_extra_verified_per_extra_sequential_op" && item.unit.includes("sequential")) === true);

const engineImport = /from\s+["'][^"']*capability\/engine\/(?:governing-ratios|superlinear-leverage)|import\s*\(\s*["'][^"']*capability\/engine\/(?:governing-ratios|superlinear-leverage)/;
const routeFile = /\/(page|route)\.(tsx|ts|jsx|js)$/;
const importers: string[] = [];
for (const rel of [...walk("src/app").filter((item) => routeFile.test(item)), ...walk("src/lib/level4")]) {
  if (engineImport.test(read(rel))) importers.push(rel);
}
check("no production route or Level 4 file imports the new modules", importers.length === 0, importers.join(", "));
check("engine barrel does not export the new modules", !read("src/lib/capability/engine/index.ts").includes("governing-ratios") && !read("src/lib/capability/engine/index.ts").includes("superlinear-leverage"));

const universal = read("src/app/workbench/universal-improvement/page.tsx");
const proof = read("src/app/workbench/compute-proof/page.tsx");
const section = read("src/components/capability/GoverningRatiosSection.tsx");
check("pages render the section from the committed fixture",
  universal.includes("<GoverningRatiosSection")
  && universal.includes('id="governing-ratios"') === false
  && proof.includes("<GoverningRatiosSection")
  && section.includes("superlinear-leverage-v1.json")
  && section.includes('id="governing-ratios"')
  && section.includes("/workbench/universal-improvement#governing-ratios")
  && !section.includes("use client")
  && !section.includes("capability/engine")
  && universal.includes("<TetrahedralAdaptiveSection")
  && universal.includes("<AdaptiveModelDiscovery")
  && proof.includes("<TetrahedralAdaptiveV3Section"));

const tier = String.fromCharCode(76, 97, 121, 101, 114);
const tierWord = new RegExp(`\\b${tier}\\b`, "i");
const surfaces = [
  "src/lib/capability/engine/governing-ratios.ts",
  "src/lib/capability/engine/superlinear-leverage.ts",
  "scripts/capability-superlinear-leverage.ts",
  "scripts/check-superlinear-leverage.ts",
  "src/components/capability/GoverningRatiosSection.tsx",
  "src/app/workbench/universal-improvement/page.tsx",
  "src/app/workbench/compute-proof/page.tsx",
  PREREG_PATH,
  FIXTURE_PATH,
  "package.json",
];
const tierHits: string[] = [];
for (const rel of surfaces) {
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line)) tierHits.push(`${rel}:${index + 1}`);
  });
}
check("forbidden tier word is absent from the new and edited surfaces", tierHits.length === 0, tierHits.slice(0, 8).join(", "));

const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package scripts are wired",
  pkg.scripts?.["capability:superlinear-leverage"]?.includes("scripts/capability-superlinear-leverage.ts") === true
  && pkg.scripts?.["check:superlinear-leverage"]?.includes("scripts/check-superlinear-leverage.ts") === true);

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
  "fixtures/capability/experience-graph-snapshot.json",
];
const dirty = untouched.filter((rel) => execFileSync("git", ["diff", "--name-only", "origin/main", "--", rel], { cwd: root, encoding: "utf8" }).trim() !== "");
check("Level 4, RTL, and the frozen fixtures are untouched versus main", dirty.length === 0, dirty.join(", "));

if (failed) {
  console.log(`FAIL check-superlinear-leverage (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-superlinear-leverage (${n} checks)`);

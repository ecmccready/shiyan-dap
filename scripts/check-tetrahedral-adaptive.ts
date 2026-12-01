/**
 * TEST ONLY. Adaptive depth stays an experimental software simulation.
 * It does not replace the fixed-depth benchmarks, the virtual chip, or a physical board.
 *
 * Run: npm run check:tetrahedral-adaptive
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { demonstrateRule } from "../src/lib/capability/engine/tetrahedral/adaptive";
import { ADAPTIVE_CHECK_COMMAND, ADAPTIVE_CRITICAL_PATH_LABEL, ADAPTIVE_FIXTURE_PATH, ADAPTIVE_REPLAY_COMMAND, buildTetrahedralAdaptiveFixture } from "../src/lib/capability/engine/tetrahedral/adaptive-benchmark";
import { SOURCE_FIXTURE, SOURCE_FIXTURE_SHA256, STATUS_LABEL } from "../src/lib/capability/engine/tetrahedral/benchmark";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const sha = (text: string) => createHash("sha256").update(text).digest("hex");

const BODY_SHA256 = "1f9ab379dcdc6543e6b0aaa860c1eacfff1fe4e478403c19a1abfe60778393e3";
const FILE_SHA256 = "7ea373d270087be6270a959bfa9597b5c8d30009a32b94eef8dd97bf3cf08b6c";

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

const built = buildTetrahedralAdaptiveFixture(root);
const again = buildTetrahedralAdaptiveFixture(root);
const fixtureText = read(ADAPTIVE_FIXTURE_PATH);
check("replay is deterministic", built.text === again.text && built.hash === again.hash);
check("committed fixture matches the replay", fixtureText === built.text);
check("body and file hashes are the committed pair", built.hash === BODY_SHA256 && sha(fixtureText) === FILE_SHA256);

const fixture = JSON.parse(fixtureText) as {
  status: string;
  critical_path_label: string;
  silicon_speedup_claimed: boolean;
  units_are_not_directly_comparable: boolean;
  power: string;
  physical_allocator: boolean;
  automatic_charging: boolean;
  contains_phi: boolean;
  clinical_claims: boolean;
  level_4_writes: boolean;
  acquisition_gate: { status_line: string; met_count: number; condition_count: number };
  source: { fixture_sha256: string; seeds: number[] };
  distribution: {
    initial_depth: Record<string, number>;
    final_depth: Record<string, number>;
    actions: { hold: number; expand: number; contract: number };
    tasks: number;
  };
  experiment: {
    base_operations: number;
    verification_operations: number;
    coordination_operations: number;
    sequential_total_operations: number;
    modeled_parallel_critical_path_operations: number;
  };
  final_pass: {
    E_prediction: number;
    E_verification: number;
    C_computation: number;
    selector_agreements: number;
    reference_output_agreements: number;
    probes_rejected: number;
    tasks: number;
    verified_useful_outcomes: number;
    objective: number;
  };
  passes: { sequential_total_operations: number; modeled_parallel_critical_path_operations: number; base_operations: number; verification_operations: number; coordination_operations: number }[];
  traces: {
    seed: number;
    initialL: number;
    finalL: number;
    action: string;
    workload: string;
    intermediate: { probe_rejected: boolean };
    final: { probe_rejected: boolean; verified_useful: boolean; reference_output_agreement: boolean };
  }[];
  comparison: {
    fixed_level_1: { sequential_total_operations: number; verified_useful_outcomes: number };
    fixed_level_2: { sequential_total_operations: number };
    fixed_level_3: { sequential_total_operations: number; modeled_parallel_critical_path_operations: number };
    hardware_wall_us_not_used_in_op_counts: boolean;
    cost_per_verified_outcome: Record<string, {
      C_compute: number;
      C_communication: number;
      C_verification: number;
      sequential_operations: number;
      verified_useful_outcomes: number;
      sequential_cost_per_verified_outcome: number;
      critical_path_cost_per_verified_outcome: number;
    }>;
    note: string;
  };
  virtual_chip: { suite_wall_us_6: number; unit: string; note: string };
  rule_demonstrations: { name: string; action: string; initialL: number; finalL: number; reason: string }[];
  replay: { command: string; check: string };
  software_host_timing: { stored: boolean };
  lambda: number;
  mu: number;
};

check("status and the critical-path label stay in software units",
  fixture.status === STATUS_LABEL
  && fixture.critical_path_label === ADAPTIVE_CRITICAL_PATH_LABEL
  && fixture.silicon_speedup_claimed === false
  && fixture.units_are_not_directly_comparable === true
  && fixture.software_host_timing.stored === false
  && fixture.comparison.hardware_wall_us_not_used_in_op_counts === true
  && !fixtureText.includes("host_elapsed"));

check("the 20 tasks use depths 1, 2, and 3 and every probe is rejected",
  fixture.distribution.tasks === 20
  && fixture.distribution.initial_depth["1"] === 6
  && fixture.distribution.initial_depth["2"] === 10
  && fixture.distribution.initial_depth["3"] === 4
  && fixture.distribution.final_depth["1"] === 12
  && fixture.distribution.final_depth["2"] === 0
  && fixture.distribution.final_depth["3"] === 8
  && fixture.distribution.actions.hold === 10
  && fixture.distribution.actions.expand === 4
  && fixture.distribution.actions.contract === 6
  && fixture.traces.length === 20
  && fixture.traces.every((trace) => (trace.seed === 53 || trace.seed === 59) && trace.intermediate.probe_rejected && trace.final.probe_rejected)
  && fixture.final_pass.probes_rejected === 20
  && fixture.final_pass.tasks === 20
  && fixture.source.seeds.join(",") === "53,59"
  && fixture.source.fixture_sha256 === SOURCE_FIXTURE_SHA256);

check("final agreement is the measured 16 of 20, not a forced 20",
  fixture.final_pass.selector_agreements === 16
  && fixture.final_pass.reference_output_agreements === 16
  && fixture.final_pass.verified_useful_outcomes === 16
  && fixture.final_pass.E_prediction === 0.2
  && fixture.final_pass.E_verification === 0
  && fixture.traces.filter((trace) => trace.final.verified_useful).length === 16
  && fixture.traces.filter((trace) => !trace.final.verified_useful).every((trace) => trace.workload === "sustained" && trace.finalL === 3 && trace.action === "hold"));

check("adaptive costs add and match the cost-per-result formula",
  fixture.passes.length === 8
  && fixture.experiment.sequential_total_operations === fixture.experiment.base_operations + fixture.experiment.verification_operations + fixture.experiment.coordination_operations
  && fixture.experiment.sequential_total_operations === 67200
  && fixture.experiment.modeled_parallel_critical_path_operations === 19368
  && fixture.experiment.sequential_total_operations === fixture.passes.reduce((sum, pass) => sum + pass.sequential_total_operations, 0)
  && fixture.experiment.modeled_parallel_critical_path_operations === fixture.passes.reduce((sum, pass) => sum + pass.modeled_parallel_critical_path_operations, 0)
  && fixture.passes.every((pass) => pass.sequential_total_operations === pass.base_operations + pass.verification_operations + pass.coordination_operations));

const adaptiveCost = fixture.comparison.cost_per_verified_outcome.adaptive;
const level1Cost = fixture.comparison.cost_per_verified_outcome.fixed_level_1;
check("cost per verified result uses compute plus communication plus verification",
  adaptiveCost !== undefined
  && level1Cost !== undefined
  && adaptiveCost.sequential_operations === adaptiveCost.C_compute + adaptiveCost.C_communication + adaptiveCost.C_verification
  && adaptiveCost.verified_useful_outcomes === 16
  && adaptiveCost.sequential_cost_per_verified_outcome === adaptiveCost.sequential_operations / 16
  && adaptiveCost.critical_path_cost_per_verified_outcome === fixture.experiment.modeled_parallel_critical_path_operations / 16
  && level1Cost.verified_useful_outcomes === 20
  && level1Cost.sequential_operations === 34446
  && fixture.comparison.fixed_level_1.sequential_total_operations === 34446
  && fixture.comparison.fixed_level_2.sequential_total_operations === 42612
  && fixture.comparison.fixed_level_3.sequential_total_operations === 70300
  && fixture.comparison.fixed_level_3.modeled_parallel_critical_path_operations === 6933
  && fixture.comparison.note.includes("not a silicon speedup")
  && fixture.final_pass.objective === fixture.final_pass.E_prediction + fixture.lambda * fixture.final_pass.E_verification + fixture.mu * fixture.final_pass.C_computation);

check("virtual chip wall time stays out of the operation cost",
  fixture.virtual_chip.suite_wall_us_6 === 2305.627154
  && fixture.virtual_chip.unit === "hardware-simulation microseconds"
  && fixture.virtual_chip.note.includes("not a software operation count"));

const shown = demonstrateRule();
check("the controller demonstrations expand, contract, hold, and reject an unverified probe",
  fixture.rule_demonstrations.length === 5
  && shown.length === 5
  && fixture.rule_demonstrations.every((item, index) => item.name === shown[index]?.name && item.action === shown[index]?.action && item.finalL === shown[index]?.finalL)
  && fixture.rule_demonstrations.some((item) => item.action === "expand" && item.reason.toLowerCase().includes("unverified probe"))
  && fixture.rule_demonstrations.some((item) => item.action === "contract")
  && fixture.rule_demonstrations.some((item) => item.name === "resource-cap-blocks-expansion" && item.initialL === 1 && item.finalL === 1));

check("boundaries stay locked",
  fixture.power === "needs real board"
  && fixture.physical_allocator === false
  && fixture.level_4_writes === false
  && fixture.acquisition_gate.status_line === "LOCKED"
  && fixture.acquisition_gate.met_count === 0
  && fixture.acquisition_gate.condition_count === 5
  && fixture.automatic_charging === false
  && fixture.contains_phi === false
  && fixture.clinical_claims === false
  && fixture.replay.command === ADAPTIVE_REPLAY_COMMAND
  && fixture.replay.check === ADAPTIVE_CHECK_COMMAND);

const proof = read("src/app/workbench/compute-proof/page.tsx");
const universal = read("src/app/workbench/universal-improvement/page.tsx");
const section = read("src/components/capability/TetrahedralAdaptiveSection.tsx");
const diagram = read("src/components/capability/MultiscaleComputeHierarchy.tsx");
check("compute-proof shows adaptive scaling beside the fixed depths",
  proof.includes("<TetrahedralAdaptiveSection")
  && proof.includes("<TetrahedralLevel3Section")
  && proof.includes("<AdaptiveModelDiscovery")
  && universal.includes("<TetrahedralAdaptiveSection")
  && universal.includes('variant="summary"')
  && diagram.includes("16-Cell Recursive Cluster + Adaptive Scaling")
  && diagram.includes("Conceptual hierarchy. The higher levels are proposed extensions, not all completed or performance-validated.")
  && section.includes("not a physical allocator")
  && section.includes("needs real board")
  && section.includes("LOCKED, 0 of 5")
  && section.includes("No PHI")
  && section.includes("No clinical claims")
  && section.includes("Sequential cost per verified result")
  && !section.includes("use client")
  && !section.includes("capability/engine"));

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
  "src/lib/capability/engine/tetrahedral/adaptive.ts",
  "src/lib/capability/engine/tetrahedral/adaptive-benchmark.ts",
  "src/lib/capability/engine/tetrahedral/depth-runner.ts",
  "scripts/tetrahedral-adaptive-benchmark.ts",
  "scripts/check-tetrahedral-adaptive.ts",
  "src/components/capability/TetrahedralAdaptiveSection.tsx",
  "src/components/capability/MultiscaleComputeHierarchy.tsx",
  "src/app/workbench/compute-proof/page.tsx",
  "src/app/workbench/universal-improvement/page.tsx",
  ADAPTIVE_FIXTURE_PATH,
];
const tierHits: string[] = [];
for (const rel of surfaces) {
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line)) tierHits.push(`${rel}:${index + 1}`);
  });
}
check("forbidden tier word is absent from the adaptive surfaces", tierHits.length === 0, tierHits.join(", "));

const untouched = [
  "src/lib/level4",
  "hw",
  SOURCE_FIXTURE,
  "fixtures/capability/tetrahedral-cell-v1.json",
  "fixtures/capability/tetrahedral-cluster-l2-v1.json",
  "fixtures/capability/hybrid-addrw12-fix-v1.json",
];
const dirty = untouched.filter((rel) => execFileSync("git", ["diff", "--name-only", "origin/main", "--", rel], { cwd: root, encoding: "utf8" }).trim() !== "");
check("Level 4, RTL, and the frozen fixtures are untouched versus main", dirty.length === 0, dirty.join(", "));

if (failed) {
  console.log(`FAIL check-tetrahedral-adaptive (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-tetrahedral-adaptive (${n} checks)`);

/**
 * TEST ONLY. Level 3 stays an experimental software simulation.
 * It does not replace Level 1, Level 2, the virtual chip, or a physical board.
 *
 * Run: npm run check:tetrahedral-cluster-l3
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { SOURCE_FIXTURE, SOURCE_FIXTURE_SHA256, STATUS_LABEL } from "../src/lib/capability/engine/tetrahedral/benchmark";
import { LEVEL3_CHECK_COMMAND, LEVEL3_CRITICAL_PATH_LABEL, LEVEL3_FIXTURE_PATH, LEVEL3_REPLAY_COMMAND, buildTetrahedralLevel3Fixture } from "../src/lib/capability/engine/tetrahedral/level3-benchmark";
import { verifyLevel3Assembly } from "../src/lib/capability/engine/tetrahedral/level3";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const sha = (text: string) => createHash("sha256").update(text).digest("hex");

const BODY_SHA256 = "9ce9b531b6171b90c7f6a85c174341b0dc6eed8ebca913350407f2d480ceceb2";
const FILE_SHA256 = "43a14b2b58ec6f6bb5187489dff9be0905872b3dc28650ca08997eced909fbaf";

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

const built = buildTetrahedralLevel3Fixture(root);
const again = buildTetrahedralLevel3Fixture(root);
const fixtureText = read(LEVEL3_FIXTURE_PATH);
check("replay is deterministic", built.text === again.text && built.hash === again.hash);
check("committed fixture matches the replay", fixtureText === built.text);
check("body and file hashes are the committed pair", built.hash === BODY_SHA256 && sha(fixtureText) === FILE_SHA256);

const fixture = JSON.parse(fixtureText) as {
  status: string;
  level: number;
  level_3_measured: boolean;
  level_4_measured: boolean;
  level_4_writes: boolean;
  recursive_rule: string;
  critical_path_label: string;
  silicon_speedup_claimed: boolean;
  units_are_not_directly_comparable: boolean;
  power: string;
  physical_validation: string;
  physical_allocator: boolean;
  automatic_charging: boolean;
  contains_phi: boolean;
  clinical_claims: boolean;
  acquisition_gate: { status_line: string; met_count: number; condition_count: number };
  source: { fixture: string; fixture_sha256: string; seeds: number[]; tasks: number };
  one_cell_fixture: { fixture_sha256: string };
  level_2_fixture: { fixture_sha256: string; level_3_measured: boolean };
  load_imbalance: { cells_with_one_task: number; cells_with_two_tasks: number; two_task_cells: string[]; critical_path_observation: string };
  experiment: {
    base_operations: number;
    verification_operations: number;
    local_verification_operations: number;
    intra_cluster_verification_operations: number;
    inter_cluster_verification_operations: number;
    coordination_operations: number;
    level2_intra_cluster_coordination_operations: number;
    level3_inter_cluster_coordination_operations: number;
    sequential_total_operations: number;
    modeled_parallel_critical_path_operations: number;
  };
  passes: {
    base_operations: number;
    verification_operations: number;
    coordination_operations: number;
    sequential_total_operations: number;
    intra_critical_path_operations: number;
    inter_critical_path_operations: number;
    modeled_parallel_critical_path_operations: number;
    probes_offered: number;
    probes_rejected: number;
    intra_probes_rejected: number;
    selector_agreements: number;
    reference_output_agreements: number;
    E_prediction: number;
    cells: { tasks: number; intra_total_operations: number; inter_total_operations: number; total_operations: number }[];
  }[];
  final_pass: { probes_offered: number; probes_rejected: number; selector_agreements: number; reference_output_agreements: number; E_prediction: number; E_verification: number; C_computation: number };
  correctness: { tasks: number; probes_rejected: number; probes_offered: number; selector_agreements: number; reference_output_agreements: number };
  comparison: {
    level_1: { sequential_total_operations: number; critical_path_operations: number; coordination_operations: number };
    level_2: { sequential_total_operations: number; critical_path_operations: number; coordination_operations: number };
    level_3: { sequential_total_operations: number; modeled_parallel_critical_path_operations: number };
    operation_count_ratios: { note: string };
    hardware_wall_us_not_used_in_op_counts: boolean;
  };
  virtual_chip: {
    fmax_mhz: number;
    fmax_label: string;
    held_out_suite: {
      adaptive_wall_us_6: number;
      always_hybrid_wall_us_6: number;
      bit_exact_tasks: number;
      tasks: number;
      unchanged_confirmation: { held_out_mismatches: number; v03_grid_cycle_regression: string; held_out_cells_compared: number };
    };
    addrw12_full_replacement: { cells: { workload: string; seed: number; cycles: number; fmax_mhz: number }[]; note: string };
  };
  cluster: { clusters: number; cells: number; messages: number; delivered: number };
  evidence_gate: { pass: boolean; unverified_blocked: boolean };
  replay: { command: string; check: string; fixture: string };
  fixture_sha256: string;
  software_host_timing: { stored: boolean };
  comparability: string;
};

check("status, depth, and the critical-path label stay in software units",
  fixture.status === STATUS_LABEL
  && fixture.level === 3
  && fixture.level_3_measured === true
  && fixture.level_4_measured === false
  && fixture.level_4_writes === false
  && fixture.recursive_rule === "C_{n+1} = F(C_n, C_n, C_n, C_n)"
  && fixture.critical_path_label === LEVEL3_CRITICAL_PATH_LABEL
  && LEVEL3_CRITICAL_PATH_LABEL === "modeled parallel critical path across 16 cells / 4 clusters in software simulation, not hardware wall time"
  && fixture.silicon_speedup_claimed === false
  && fixture.units_are_not_directly_comparable === true
  && fixture.software_host_timing.stored === false
  && !fixtureText.includes("host_elapsed"));

check("sixteen cells and the uneven 20-task partition are recorded",
  fixture.cluster.clusters === 4
  && fixture.cluster.cells === 16
  && fixture.load_imbalance.cells_with_two_tasks === 4
  && fixture.load_imbalance.cells_with_one_task === 12
  && fixture.load_imbalance.two_task_cells.join(",") === "W-A,X-A,Y-A,Z-A"
  && fixture.load_imbalance.critical_path_observation.includes("two-task"));

check("operation totals add and the critical path is the barrier maximum",
  fixture.passes.length === 8
  && fixture.experiment.sequential_total_operations === fixture.experiment.base_operations + fixture.experiment.verification_operations + fixture.experiment.coordination_operations
  && fixture.experiment.verification_operations === fixture.experiment.local_verification_operations + fixture.experiment.intra_cluster_verification_operations + fixture.experiment.inter_cluster_verification_operations
  && fixture.experiment.coordination_operations === fixture.experiment.level2_intra_cluster_coordination_operations + fixture.experiment.level3_inter_cluster_coordination_operations
  && fixture.experiment.base_operations === 34156
  && fixture.experiment.verification_operations === 1920
  && fixture.experiment.coordination_operations === 34224
  && fixture.experiment.level2_intra_cluster_coordination_operations === 23400
  && fixture.experiment.level3_inter_cluster_coordination_operations === 10824
  && fixture.experiment.sequential_total_operations === 70300
  && fixture.experiment.modeled_parallel_critical_path_operations === 6933
  && fixture.passes.every((pass) => {
    const intra = Math.max(...pass.cells.map((cell) => cell.intra_total_operations));
    const inter = Math.max(...pass.cells.map((cell) => cell.inter_total_operations));
    return pass.modeled_parallel_critical_path_operations === intra + inter
      && pass.intra_critical_path_operations === intra
      && pass.inter_critical_path_operations === inter
      && pass.sequential_total_operations === pass.base_operations + pass.verification_operations + pass.coordination_operations
      && pass.cells.filter((cell) => cell.tasks === 2).length === 4
      && pass.probes_rejected === 20
      && pass.intra_probes_rejected === 20;
  }));

check("final pass agrees and rejects every unverified probe",
  fixture.final_pass.probes_offered === 20
  && fixture.final_pass.probes_rejected === 20
  && fixture.final_pass.selector_agreements === 20
  && fixture.final_pass.reference_output_agreements === 20
  && fixture.final_pass.E_prediction === 0
  && fixture.final_pass.E_verification === 0
  && fixture.correctness.tasks === 20
  && fixture.correctness.probes_rejected === fixture.correctness.probes_offered
  && fixture.evidence_gate.pass === true
  && fixture.evidence_gate.unverified_blocked === true
  && fixture.cluster.messages === fixture.cluster.delivered
  && fixture.cluster.messages === 640);

check("Level 1 and Level 2 comparison figures are the committed fixtures",
  fixture.source.fixture === SOURCE_FIXTURE
  && fixture.source.fixture_sha256 === SOURCE_FIXTURE_SHA256
  && fixture.source.seeds.join(",") === "53,59"
  && fixture.one_cell_fixture.fixture_sha256 === "057b2472b65aa9430535180bafa08ad92dbb197b00efdf6db5457e378f52b528"
  && fixture.level_2_fixture.fixture_sha256 === "eb6c223f81ade810031df2d919795755a5dbf8072a27f62de8b6e9afb0fb8d80"
  && fixture.level_2_fixture.level_3_measured === false
  && fixture.comparison.level_1.sequential_total_operations === 34446
  && fixture.comparison.level_1.critical_path_operations === 34446
  && fixture.comparison.level_1.coordination_operations === 0
  && fixture.comparison.level_2.sequential_total_operations === 42612
  && fixture.comparison.level_2.critical_path_operations === 10653
  && fixture.comparison.level_2.coordination_operations === 7388
  && fixture.comparison.level_3.sequential_total_operations === 70300
  && fixture.comparison.hardware_wall_us_not_used_in_op_counts === true
  && fixture.comparison.operation_count_ratios.note.includes("not a hardware speedup"));

check("corrected virtual chip figures stay in their own unit",
  fixture.virtual_chip.held_out_suite.adaptive_wall_us_6 === 2305.627154
  && fixture.virtual_chip.held_out_suite.always_hybrid_wall_us_6 === 2331.193243
  && fixture.virtual_chip.held_out_suite.bit_exact_tasks === 20
  && fixture.virtual_chip.held_out_suite.tasks === 20
  && fixture.virtual_chip.held_out_suite.unchanged_confirmation.held_out_mismatches === 0
  && fixture.virtual_chip.held_out_suite.unchanged_confirmation.held_out_cells_compared === 20
  && fixture.virtual_chip.held_out_suite.unchanged_confirmation.v03_grid_cycle_regression === "none"
  && fixture.virtual_chip.fmax_mhz === 39.474205017089844
  && fixture.virtual_chip.fmax_label.includes("pre-fix baseline")
  && fixture.virtual_chip.addrw12_full_replacement.note.includes("Icarus Verilog 12.0")
  && fixture.virtual_chip.addrw12_full_replacement.cells.map((cell) => `${cell.workload}:${cell.seed}:${cell.cycles}`).join(",")
    === "burst:53:11203,burst:59:11185,sustained:53:35754,sustained:59:35761"
  && fixture.comparability.includes("not directly comparable")
  && fixture.comparability.includes("12.0"));

check("boundaries stay locked",
  fixture.power === "needs real board"
  && fixture.physical_validation === "not yet physically validated"
  && fixture.physical_allocator === false
  && fixture.acquisition_gate.status_line === "LOCKED"
  && fixture.acquisition_gate.met_count === 0
  && fixture.acquisition_gate.condition_count === 5
  && fixture.automatic_charging === false
  && fixture.contains_phi === false
  && fixture.clinical_claims === false
  && fixture.replay.command === LEVEL3_REPLAY_COMMAND
  && fixture.replay.check === LEVEL3_CHECK_COMMAND
  && fixture.replay.fixture === LEVEL3_FIXTURE_PATH);

const assembly = verifyLevel3Assembly();
check("Level 3 assembly is four clusters of four cells", assembly.pass === true && assembly.cells === 16 && assembly.clusters === 4 && assembly.directed_edges === 12);

const proof = read("src/app/workbench/compute-proof/page.tsx");
const universal = read("src/app/workbench/universal-improvement/page.tsx");
const section = read("src/components/capability/TetrahedralLevel3Section.tsx");
const diagram = read("src/components/capability/MultiscaleComputeHierarchy.tsx");
check("compute-proof renders Level 3 and the scale diagram",
  proof.includes("<TetrahedralLevel3Section")
  && proof.includes("<MultiscaleComputeHierarchy")
  && proof.includes("<AdaptiveModelDiscovery")
  && proof.includes("<WiringStatus")
  && proof.includes("<LicensingNotice")
  && universal.includes("<TetrahedralLevel3Section")
  && universal.includes('variant="summary"')
  && !proof.includes("use client")
  && !section.includes("use client")
  && !section.includes("capability/engine"));
check("the diagram caption is the scale caption",
  diagram.includes("Conceptual hierarchy. The higher levels are proposed extensions, not all completed or performance-validated.")
  && section.includes("not a physical allocator")
  && section.includes("needs real board")
  && section.includes("LOCKED, 0 of 5")
  && section.includes("No PHI")
  && section.includes("No clinical claims")
  && section.includes("Not a challenge to or replacement for Google"));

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

const tetraImport = /from\s+["'][^"']*tetrahedral|import\s*\(\s*["'][^"']*tetrahedral|require\s*\(\s*["'][^"']*tetrahedral/;
const routeFile = /\/(page|route)\.(tsx|ts|jsx|js)$/;
const importers: string[] = [];
for (const rel of [...walk("src/app").filter((item) => routeFile.test(item)), ...walk("src/lib/level4")]) {
  if (tetraImport.test(read(rel))) importers.push(rel);
}
check("no production route or Level 4 file imports a tetrahedral module", importers.length === 0, importers.join(", "));
check("engine barrel does not export the tetrahedral modules", !read("src/lib/capability/engine/index.ts").includes("tetrahedral"));

const tier = String.fromCharCode(76, 97, 121, 101, 114);
const tierWord = new RegExp(`\\b${tier}\\b`, "i");
const surfaces = [
  ...walk("src/lib/capability/engine/tetrahedral"),
  "scripts/tetrahedral-cluster-l3-benchmark.ts",
  "scripts/check-tetrahedral-cluster-l3.ts",
  "src/components/capability/TetrahedralLevel3Section.tsx",
  "src/components/capability/MultiscaleComputeHierarchy.tsx",
  "src/app/workbench/compute-proof/page.tsx",
  "src/app/workbench/universal-improvement/page.tsx",
  "package.json",
  LEVEL3_FIXTURE_PATH,
];
const tierHits: string[] = [];
for (const rel of surfaces) {
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line)) tierHits.push(`${rel}:${index + 1}`);
  });
}
check("forbidden tier word is absent from the Level 3 surfaces", tierHits.length === 0, tierHits.join(", "));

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
  console.log(`FAIL check-tetrahedral-cluster-l3 (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-tetrahedral-cluster-l3 (${n} checks)`);

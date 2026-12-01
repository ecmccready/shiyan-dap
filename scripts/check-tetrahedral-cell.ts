/**
 * TEST ONLY. The tetrahedral cell stays an experimental software simulation.
 * It does not replace the virtual chip, and production routes do not import it.
 *
 * Run: npm run check:tetrahedral-cell
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  ANGLE_DEGREES,
  NORMALIZED,
  PAIR_DOT_TARGET,
  RAW,
  TOLERANCE,
  VECTOR_IDS,
  pairIds,
  verifyGeometry,
} from "../src/lib/capability/engine/tetrahedral/geometry";
import { verifyEvidenceGate } from "../src/lib/capability/engine/tetrahedral/cell";
import { verifyClusterAssembly } from "../src/lib/capability/engine/tetrahedral/cluster";
import {
  SOURCE_FIXTURE,
  SOURCE_FIXTURE_SHA256,
  STATUS_LABEL,
  buildTetrahedralFixture,
} from "../src/lib/capability/engine/tetrahedral/benchmark";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

const near = (value: number, target: number) => Math.abs(value - target) <= TOLERANCE;
const sqrt3 = Math.sqrt(3);
const geometry = verifyGeometry();
check("geometry verification passes", geometry.pass);
check("v1 is (1, 1, 1)", RAW.v1[0] === 1 && RAW.v1[1] === 1 && RAW.v1[2] === 1);
check("v2 is (1, -1, -1)", RAW.v2[0] === 1 && RAW.v2[1] === -1 && RAW.v2[2] === -1);
check("v3 is (-1, 1, -1)", RAW.v3[0] === -1 && RAW.v3[1] === 1 && RAW.v3[2] === -1);
check("v4 is (-1, -1, 1)", RAW.v4[0] === -1 && RAW.v4[1] === -1 && RAW.v4[2] === 1);
check("normalized vectors are raw components divided by sqrt(3)", VECTOR_IDS.every((id) =>
  NORMALIZED[id].every((component, index) => component === RAW[id][index]! / sqrt3)));
check("every normalized norm is 1", VECTOR_IDS.every((id) => near(geometry.norm[id], 1)));
check("every raw norm is sqrt(3)", VECTOR_IDS.every((id) => near(geometry.raw_norm[id], sqrt3)));
const pairs = pairIds();
check("six distinct pairs", pairs.length === 6);
check("every pair dot is -1/3", pairs.every(([a, b]) => near(
  geometry.pairwise_dots.find((pair) => pair.a === a && pair.b === b)?.dot ?? Number.NaN,
  PAIR_DOT_TARGET,
)));
check("pairwise matrix diagonal is 1", geometry.pairwise_matrix.every((row, index) => near(row[index] ?? Number.NaN, 1)));
check("normalized sum is the zero vector", geometry.normalized_sum.every((component) => near(component, 0)));
check("raw sum is exactly zero", geometry.raw_sum[0] === 0 && geometry.raw_sum[1] === 0 && geometry.raw_sum[2] === 0);
check("angle equals arccos(-1/3) in degrees", ANGLE_DEGREES === (Math.acos(-1 / 3) * 180) / Math.PI);
check("angle is 109.47122063449069 within tolerance", near(ANGLE_DEGREES, 109.47122063449069));
check("all six angles match", geometry.pairwise_dots.every((pair) => near(pair.angle_degrees, ANGLE_DEGREES)));

const built = buildTetrahedralFixture(root);
const again = buildTetrahedralFixture(root);
const fixtureRel = "fixtures/capability/tetrahedral-cell-v1.json";
const fixtureText = read(fixtureRel);
check("replay is deterministic", built.text === again.text && built.hash === again.hash);
check("committed fixture matches the replay", fixtureText === built.text);
const fixture = JSON.parse(fixtureText) as {
  status: string;
  lambda: number;
  mu: number;
  objective_formula: string;
  geometry: { vector_sha256: string; pass: boolean };
  source: { fixture: string; fixture_sha256: string; seeds: number[] };
  virtual_chip: {
    suite_wall_us: number;
    suite_wall_us_6: number;
    throughput_tasks_per_microsecond: number;
    tasks: number;
    selected_wall_us_sum_matches_suite: boolean;
  };
  tetrahedral_cell: {
    cells_exercised: number;
    cluster_used_for_throughput: boolean;
    learning_passes: number;
    passes: { pass: number; E_prediction: number; E_verification: number; C_computation: number; objective: number }[];
    minimizing_pass: { pass: number; objective: number; E_prediction: number; C_computation: number };
    final_pass: { probes_rejected: number; verification_operations: number; C_computation: number; verification_overhead_percent: number };
  };
  correctness: { tasks: number; selector_agreements: number; probes_rejected: number; reference_output_agreements: number };
  tasks: { seed: number; workload: string; addr_w: number; predicted_strategy: string; measured_best: string; selected_wall_us: number; selected_cycles: number; selected_bit_exact: boolean; selector_agreement: boolean; reference_output_agreement: boolean; probe_rejected: boolean }[];
  cluster: { pass: boolean; cells: number; messages: number; delivered: number };
  evidence_gate: { pass: boolean; unverified_blocked: boolean };
  software_host_timing: { stored: boolean };
  comparability: string;
  power: string;
  physical_validation: string;
  physical_fpga_or_chip_validation_claimed: boolean;
  acquisition_gate: { status_line: string; met_count: number; condition_count: number };
  automatic_charging: boolean;
  fixture_sha256: string;
  replay: { command: string; check: string };
};
check("fixture hash field matches the sealed body", fixture.fixture_sha256 === built.hash && built.hash.length === 64);
check("vector hash matches the geometry payload", fixture.geometry.vector_sha256 === geometry.vector_sha256 && geometry.vector_sha256.length === 64);
check("source fixture hash is the committed v0.3 file", fixture.source.fixture_sha256 === SOURCE_FIXTURE_SHA256 && fixture.source.fixture_sha256.startsWith("8f2674c5"));
check("lambda and mu stay at the declared weights", fixture.lambda === 1 && fixture.mu === 1);
check("objective formula is recorded", fixture.objective_formula === "min_θ [ E_prediction + λ E_verification + μ C_computation ]");
check("one cell is exercised and the cluster is not the throughput run",
  fixture.tetrahedral_cell.cells_exercised === 1 && fixture.tetrahedral_cell.cluster_used_for_throughput === false);
check("host timing is not stored", fixture.software_host_timing.stored === false && !fixtureText.includes("host_elapsed"));
check("objective terms recompute the scalar", fixture.tetrahedral_cell.passes.every((pass) =>
  pass.objective === pass.E_prediction + fixture.lambda * pass.E_verification + fixture.mu * pass.C_computation));

const minimizing = fixture.tetrahedral_cell.passes.reduce((best, pass) => {
  if (pass.objective !== best.objective) return pass.objective < best.objective ? pass : best;
  if (pass.E_prediction !== best.E_prediction) return pass.E_prediction < best.E_prediction ? pass : best;
  if (pass.C_computation !== best.C_computation) return pass.C_computation < best.C_computation ? pass : best;
  return pass.pass < best.pass ? pass : best;
});
check("minimizing pass follows the declared tie break",
  minimizing.pass === fixture.tetrahedral_cell.minimizing_pass.pass
  && minimizing.objective === fixture.tetrahedral_cell.minimizing_pass.objective);

const source = JSON.parse(read(SOURCE_FIXTURE)) as {
  suite: { adaptive_wall_us: number; adaptive_wall_us_6: number; cells: number };
  cells: { workload: string; seed: number; addr_w: number; predicted_strategy: string; measured_best: string; selected_wall_us: number; selected_bit_exact: boolean; strategies: Record<string, { cycles: number }> }[];
};
check("virtual chip suite wall is copied",
  fixture.virtual_chip.suite_wall_us === source.suite.adaptive_wall_us
  && fixture.virtual_chip.suite_wall_us_6 === source.suite.adaptive_wall_us_6
  && fixture.virtual_chip.selected_wall_us_sum_matches_suite === true
  && fixture.virtual_chip.tasks === source.suite.cells);
check("virtual chip throughput is tasks divided by the committed suite wall",
  fixture.virtual_chip.throughput_tasks_per_microsecond === fixture.virtual_chip.tasks / fixture.virtual_chip.suite_wall_us);
check("task rows copy the committed reference fields",
  fixture.tasks.length === source.cells.length
  && fixture.tasks.every((task, index) => {
    const cell = source.cells[index];
    return !!cell
      && task.seed === cell.seed
      && task.workload === cell.workload
      && task.addr_w === cell.addr_w
      && task.predicted_strategy === cell.predicted_strategy
      && task.measured_best === cell.measured_best
      && task.selected_wall_us === cell.selected_wall_us
      && task.selected_cycles === cell.strategies[cell.predicted_strategy]?.cycles
      && task.selected_bit_exact === cell.selected_bit_exact;
  }));
check("task seeds are only 53 and 59",
  fixture.source.seeds.join(",") === "53,59"
  && fixture.tasks.every((task) => task.seed === 53 || task.seed === 59)
  && new Set(fixture.tasks.map((task) => task.seed)).size === 2);
check("final-pass agreement counts match the task rows",
  fixture.correctness.selector_agreements === fixture.tasks.filter((task) => task.selector_agreement).length
  && fixture.correctness.reference_output_agreements === fixture.tasks.filter((task) => task.reference_output_agreement).length
  && fixture.correctness.probes_rejected === fixture.tasks.filter((task) => task.probe_rejected).length);
check("final pass rejects every unverified probe",
  fixture.tetrahedral_cell.final_pass.probes_rejected === fixture.tasks.length
  && fixture.tasks.every((task) => task.probe_rejected));
check("verification overhead matches the final-pass counts",
  fixture.tetrahedral_cell.final_pass.verification_overhead_percent
    === (fixture.tetrahedral_cell.final_pass.verification_operations
      / (fixture.tetrahedral_cell.final_pass.C_computation + fixture.tetrahedral_cell.final_pass.verification_operations)) * 100);

const cluster = verifyClusterAssembly();
check("4-cell cluster assembles and routes every directed message",
  cluster.pass && cluster.cells === 4 && cluster.messages === 12 && cluster.delivered === 12 && fixture.cluster.pass === true);
const gate = verifyEvidenceGate();
check("evidence gate blocks an unverified action", gate.unverified_blocked && gate.pass && fixture.evidence_gate.unverified_blocked);
check("evidence gate commits a verified match and blocks a mismatch", gate.verified_committed && gate.strategy_mismatch_blocked);

check("status label is the experimental software-simulation sentence",
  fixture.status === STATUS_LABEL
  && STATUS_LABEL === "experimental, software simulation only, not a physical chip, not a challenge to or replacement for Google's TPU");
check("comparability keeps the units apart",
  fixture.comparability.includes("Icarus Verilog")
  && fixture.comparability.includes("12.0")
  && fixture.comparability.includes("not directly comparable")
  && fixture.comparability.includes("Node/TypeScript")
  && fixture.comparability.includes("hardware-simulation"));
check("power and physical validation stay unmet",
  fixture.power === "needs real board"
  && fixture.physical_validation === "not yet physically validated"
  && fixture.physical_fpga_or_chip_validation_claimed === false
  && fixture.acquisition_gate.status_line === "LOCKED"
  && fixture.acquisition_gate.met_count === 0
  && fixture.acquisition_gate.condition_count === 5
  && fixture.automatic_charging === false);
check("replay command is the npm script",
  fixture.replay.command === "npm run tetrahedral:benchmark" && fixture.replay.check === "npm run check:tetrahedral-cell");

const proof = read("src/app/workbench/compute-proof/page.tsx");
const universal = read("src/app/workbench/universal-improvement/page.tsx");
const section = read("src/components/TetrahedralCellSection.tsx");
check("both pages render the section and stay server components",
  proof.includes("<TetrahedralCellSection")
  && universal.includes("<TetrahedralCellSection")
  && !proof.includes("use client")
  && !universal.includes("use client")
  && !section.includes("use client"));
check("compute-proof still renders the virtual-chip history",
  proof.includes("<AdaptiveComputeProof")
  && proof.includes("<AdaptiveComputeV03Proof")
  && proof.includes("<AdaptiveModelDiscovery")
  && proof.includes("<WiringStatus")
  && proof.includes("<LicensingNotice"));
check("universal improvement still renders adaptive model discovery",
  universal.includes("<AdaptiveModelDiscovery")
  && universal.includes("<SiliconRoboticsTransfer")
  && universal.includes("<SiliconRoboticsTransferV2")
  && universal.includes("<FeatureSelectedTransfer"));
check("section shows the status, the objective, and the unit boundary",
  section.includes(STATUS_LABEL)
  && section.includes("data-tetrahedral-status")
  && section.includes("{report.objective_formula}")
  && section.includes("not directly comparable")
  && section.includes("needs real board")
  && section.includes("LOCKED, 0 of 5")
  && section.includes("No automatic charging")
  && section.includes("No PHI")
  && section.includes("No clinical claims")
  && section.includes("Clinical validation and privacy safeguards are essential")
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

const tetraImport = /from\s+["'][^"']*tetrahedral|import\s*\(\s*["'][^"']*tetrahedral|require\s*\(\s*["'][^"']*tetrahedral/;
const routeFile = /\/(page|route)\.(tsx|ts|jsx|js)$/;
const importers: string[] = [];
for (const rel of [...walk("src/app").filter((item) => routeFile.test(item)), ...walk("src/lib/level4")]) {
  if (tetraImport.test(read(rel))) importers.push(rel);
}
check("no production route or Level 4 file imports a tetrahedral module", importers.length === 0, importers.join(", "));
check("engine barrel does not export the tetrahedral cell", !read("src/lib/capability/engine/index.ts").includes("tetrahedral"));

const tier = String.fromCharCode(76, 97, 121, 101, 114);
const tierWord = new RegExp(`\\b${tier}\\b`, "i");
const surfaces = [
  ...walk("src/lib/capability/engine/tetrahedral"),
  "scripts/tetrahedral-benchmark.ts",
  "scripts/check-tetrahedral-cell.ts",
  "src/components/TetrahedralCellSection.tsx",
  "src/app/workbench/compute-proof/page.tsx",
  "src/app/workbench/universal-improvement/page.tsx",
  "package.json",
  fixtureRel,
];
const tierHits: string[] = [];
for (const rel of surfaces) {
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line)) tierHits.push(`${rel}:${index + 1}`);
  });
}
check("forbidden tier word is absent from the new and edited files", tierHits.length === 0, tierHits.join(", "));

const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package scripts are wired",
  pkg.scripts?.["tetrahedral:benchmark"]?.includes("scripts/tetrahedral-benchmark.ts") === true
  && pkg.scripts?.["check:tetrahedral-cell"]?.includes("scripts/check-tetrahedral-cell.ts") === true);

const untouched = ["src/lib/level4", "fixtures/virtual-chip", "hw", SOURCE_FIXTURE, "fixtures/capability/adaptive-compute-v02.json"];
const dirty = untouched.filter((rel) => execFileSync("git", ["diff", "--name-only", "origin/main", "--", rel], { cwd: root, encoding: "utf8" }).trim() !== "");
check("virtual chip, v0.3 fixture, and Level 4 are untouched versus main", dirty.length === 0, dirty.join(", "));

if (failed) {
  console.log(`FAIL check-tetrahedral-cell (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-tetrahedral-cell (${n} checks)`);

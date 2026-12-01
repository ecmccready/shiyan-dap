/**
 * TEST ONLY. The Level 2 cluster stays an experimental software simulation.
 * It does not replace the one-cell benchmark, the virtual chip, or a physical board.
 *
 * Run: npm run check:tetrahedral-cluster
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { TetrahedralCell } from "../src/lib/capability/engine/tetrahedral/cell";
import { TetrahedralCluster } from "../src/lib/capability/engine/tetrahedral/cluster";
import {
  CELL_SPECS,
  CLUSTER_CHECK_COMMAND,
  CLUSTER_FIXTURE_PATH,
  CLUSTER_REPLAY_COMMAND,
  CRITICAL_PATH_LABEL,
  ROUTE_COORDINATION_OPS,
  buildTetrahedralClusterFixture,
} from "../src/lib/capability/engine/tetrahedral/cluster-benchmark";
import { SOURCE_FIXTURE, SOURCE_FIXTURE_SHA256, STATUS_LABEL } from "../src/lib/capability/engine/tetrahedral/benchmark";
import { NORMALIZED, PAIR_DOT_TARGET, TOLERANCE, OpCounter } from "../src/lib/capability/engine/tetrahedral/geometry";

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

const built = buildTetrahedralClusterFixture(root);
const again = buildTetrahedralClusterFixture(root);
const fixtureText = read(CLUSTER_FIXTURE_PATH);
check("replay is deterministic", built.text === again.text && built.hash === again.hash);
check("committed fixture matches the replay", fixtureText === built.text);

const fixture = JSON.parse(fixtureText) as {
  status: string;
  level: number;
  level_3_measured: boolean;
  lambda: number;
  mu: number;
  objective_formula: string;
  critical_path_label: string;
  software_unit: string;
  hardware_unit: string;
  units_are_not_directly_comparable: boolean;
  silicon_speedup_claimed: boolean;
  contains_phi: boolean;
  clinical_claims: boolean;
  automatic_charging: boolean;
  power: string;
  physical_validation: string;
  physical_fpga_or_chip_validation_claimed: boolean;
  acquisition_gate: { status_line: string; met_count: number; condition_count: number };
  source: { fixture: string; fixture_sha256: string; seeds: number[]; tasks: number };
  one_cell_fixture: { fixture: string; fixture_sha256: string; cells_exercised: number };
  virtual_chip: { unit: string; suite_wall_us: number; suite_wall_us_6: number; tasks: number };
  cluster: {
    cells: number;
    names: string[];
    positions: { slot: number; id: string; vector: string; at: number[] }[];
    messages: number;
    delivered: number;
    weight_messages: number;
    evidence_messages: number;
    weights_identical_after_barrier: boolean;
    edge_dot_target: number;
  };
  messages: { pass: number; from: number; to: number; kind: string; edge_dot: number; delivered: boolean }[];
  assignments: { index: number; slot: number; cell: string; seed: number }[];
  passes: {
    pass: number;
    base_operations: number;
    verification_operations: number;
    coordination_operations: number;
    sequential_total_operations: number;
    critical_path_per_cell_operations: number;
    E_prediction: number;
    E_verification: number;
    C_computation: number;
    objective: number;
    selector_agreements: number;
    reference_output_agreements: number;
    probes_offered: number;
    probes_rejected: number;
    probe_rejection_rate: number;
    messages: number;
    cells: { id: string; base_operations: number; verification_operations: number; coordination_operations: number; total_operations: number; local_verification_operations: number; peer_verification_operations: number }[];
  }[];
  per_cell: { id: string; vector: string; slot: number; base_operations: number; verification_operations: number; coordination_operations: number; total_operations: number; inbox_messages: number; tasks_per_pass: number }[];
  experiment: {
    base_operations: number;
    verification_operations: number;
    coordination_operations: number;
    sequential_total_operations: number;
    critical_path_per_cell_operations: number;
    coordination_overhead_percent: number;
    critical_path_label: string;
  };
  final_pass: { probes_offered: number; probes_rejected: number; selector_agreements: number; reference_output_agreements: number };
  correctness: { tasks: number; selector_agreements: number; reference_output_agreements: number; probes_rejected: number; probes_offered: number; probe_rejection_rate: number };
  tasks: { seed: number; probe_rejected: boolean; selector_agreement: boolean; reference_output_agreement: boolean; cluster_committed: boolean; cell: string }[];
  evidence_gate: { pass: boolean; unverified_blocked: boolean; verified_committed: boolean; strategy_mismatch_blocked: boolean };
  comparison: {
    one_cell: { coordination_operations: number; sequential_total_operations: number; base_operations: number; verification_operations: number; final_pass: { selector_agreements: number; tasks: number; probes_rejected: number } };
    level_2_cluster: { cells: number; coordination_operations: number; sequential_total_operations: number; critical_path_per_cell_operations: number; critical_path_label: string };
    hardware_wall_us_not_used_in_op_counts: boolean;
    operation_count_ratios: { note: string };
  };
  software_host_timing: { stored: boolean };
  comparability: string;
  coordination_note: string;
  parallel_note: string;
  replay: { command: string; check: string; fixture: string };
  fixture_sha256: string;
};

check("fixture hash field matches the sealed body", fixture.fixture_sha256 === built.hash && built.hash.length === 64);
check("status label is the experimental software-simulation sentence", fixture.status === STATUS_LABEL);
check("critical path label is the software-model sentence",
  fixture.critical_path_label === CRITICAL_PATH_LABEL
  && fixture.experiment.critical_path_label === CRITICAL_PATH_LABEL
  && fixture.comparison.level_2_cluster.critical_path_label === CRITICAL_PATH_LABEL
  && CRITICAL_PATH_LABEL === "modeled parallel critical path across 4 cells in software simulation, not hardware wall time");
check("source fixture is the committed v0.3 file",
  fixture.source.fixture === SOURCE_FIXTURE
  && fixture.source.fixture_sha256 === SOURCE_FIXTURE_SHA256
  && fixture.source.fixture_sha256.startsWith("8f2674c5")
  && fixture.source.tasks === 20
  && fixture.source.seeds.join(",") === "53,59");
check("one-cell fixture hash stays 057b2472",
  fixture.one_cell_fixture.fixture === "fixtures/capability/tetrahedral-cell-v1.json"
  && fixture.one_cell_fixture.fixture_sha256 === "057b2472b65aa9430535180bafa08ad92dbb197b00efdf6db5457e378f52b528"
  && fixture.one_cell_fixture.cells_exercised === 1);

const cellFixture = JSON.parse(read("fixtures/capability/tetrahedral-cell-v1.json")) as {
  fixture_sha256: string;
  tetrahedral_cell: { experiment: { base_operations: number; verification_operations: number }; final_pass: { selector_agreements: number; probes_rejected: number; tasks: number; C_computation: number; verification_operations: number } };
};
check("copied one-cell totals match the committed one-cell fixture",
  cellFixture.fixture_sha256 === fixture.one_cell_fixture.fixture_sha256
  && fixture.comparison.one_cell.base_operations === cellFixture.tetrahedral_cell.experiment.base_operations
  && fixture.comparison.one_cell.verification_operations === cellFixture.tetrahedral_cell.experiment.verification_operations
  && fixture.comparison.one_cell.coordination_operations === 0
  && fixture.comparison.one_cell.sequential_total_operations === cellFixture.tetrahedral_cell.experiment.base_operations + cellFixture.tetrahedral_cell.experiment.verification_operations
  && fixture.comparison.one_cell.final_pass.selector_agreements === cellFixture.tetrahedral_cell.final_pass.selector_agreements
  && fixture.comparison.one_cell.final_pass.probes_rejected === cellFixture.tetrahedral_cell.final_pass.probes_rejected);

const source = JSON.parse(read(SOURCE_FIXTURE)) as { suite: { adaptive_wall_us: number; adaptive_wall_us_6: number; cells: number } };
check("virtual-chip microseconds are copied and kept out of the operation totals",
  fixture.virtual_chip.suite_wall_us === source.suite.adaptive_wall_us
  && fixture.virtual_chip.suite_wall_us_6 === source.suite.adaptive_wall_us_6
  && fixture.virtual_chip.tasks === source.suite.cells
  && fixture.virtual_chip.unit === "hardware-simulation microseconds"
  && fixture.hardware_unit === "hardware-simulation microseconds"
  && fixture.software_unit.startsWith("counted operations")
  && fixture.units_are_not_directly_comparable === true
  && fixture.silicon_speedup_claimed === false
  && fixture.comparison.hardware_wall_us_not_used_in_op_counts === true
  && fixture.software_host_timing.stored === false
  && !fixtureText.includes("host_elapsed"));

check("four cells are A B C D at v1 v2 v3 v4",
  fixture.level === 2
  && fixture.level_3_measured === false
  && fixture.cluster.cells === 4
  && fixture.cluster.names.join(",") === "A,B,C,D"
  && fixture.per_cell.map((cell) => `${cell.id}:${cell.vector}`).join(",") === "A:v1,B:v2,C:v3,D:v4"
  && fixture.cluster.positions.every((position, index) => {
    const spec = CELL_SPECS[index];
    const expected = spec ? NORMALIZED[spec.vector] : [];
    return position.id === spec?.id
      && position.vector === spec.vector
      && position.slot === spec.slot
      && position.at[0] === expected[0]
      && position.at[1] === expected[1]
      && position.at[2] === expected[2];
  }));

check("partition gives each cell 5 tasks from seeds 53 and 59",
  fixture.assignments.length === 20
  && fixture.assignments.every((row) => row.slot === row.index % 4 && (row.seed === 53 || row.seed === 59))
  && [0, 1, 2, 3].every((slot) => fixture.assignments.filter((row) => row.slot === slot).length === 5)
  && fixture.per_cell.every((cell) => cell.tasks_per_pass === 5));

check("coordination is measured and the sequential total includes it",
  fixture.experiment.coordination_operations > 0
  && fixture.experiment.sequential_total_operations === fixture.experiment.base_operations + fixture.experiment.verification_operations + fixture.experiment.coordination_operations
  && fixture.experiment.coordination_overhead_percent === (fixture.experiment.coordination_operations / fixture.experiment.sequential_total_operations) * 100
  && fixture.comparison.level_2_cluster.coordination_operations === fixture.experiment.coordination_operations
  && fixture.comparison.level_2_cluster.sequential_total_operations === fixture.experiment.sequential_total_operations
  && fixture.coordination_note.includes("coordination overhead")
  && fixture.parallel_note.includes("sequential"));

check("critical path is the sum of per-pass busiest cells and does not exceed the sequential total",
  fixture.passes.length === 8
  && fixture.experiment.critical_path_per_cell_operations === fixture.passes.reduce((total, pass) => total + pass.critical_path_per_cell_operations, 0)
  && fixture.experiment.critical_path_per_cell_operations <= fixture.experiment.sequential_total_operations
  && fixture.comparison.level_2_cluster.critical_path_per_cell_operations === fixture.experiment.critical_path_per_cell_operations
  && fixture.passes.every((pass) => {
    const max = Math.max(...pass.cells.map((cell) => cell.total_operations));
    const base = pass.cells.reduce((total, cell) => total + cell.base_operations, 0);
    const verification = pass.cells.reduce((total, cell) => total + cell.verification_operations, 0);
    const coordination = pass.cells.reduce((total, cell) => total + cell.coordination_operations, 0);
    const local = pass.cells.reduce((total, cell) => total + cell.local_verification_operations, 0);
    const peer = pass.cells.reduce((total, cell) => total + cell.peer_verification_operations, 0);
    return pass.critical_path_per_cell_operations === max
      && pass.base_operations === base
      && pass.verification_operations === verification
      && pass.coordination_operations === coordination
      && verification === local + peer
      && pass.sequential_total_operations === base + verification + coordination
      && pass.C_computation === pass.base_operations
      && pass.objective === pass.E_prediction + fixture.lambda * pass.E_verification + fixture.mu * pass.C_computation
      && pass.cells.length === 4
      && pass.messages === 16;
  }));

check("per-cell experiment totals add up",
  fixture.per_cell.reduce((total, cell) => total + cell.base_operations, 0) === fixture.experiment.base_operations
  && fixture.per_cell.reduce((total, cell) => total + cell.verification_operations, 0) === fixture.experiment.verification_operations
  && fixture.per_cell.reduce((total, cell) => total + cell.coordination_operations, 0) === fixture.experiment.coordination_operations
  && fixture.per_cell.every((cell) => cell.total_operations === cell.base_operations + cell.verification_operations + cell.coordination_operations)
  && fixture.per_cell.every((cell) => cell.inbox_messages === 32));

check("128 directed messages were delivered on tetrahedral edges",
  fixture.cluster.messages === 128
  && fixture.cluster.delivered === 128
  && fixture.messages.length === 128
  && fixture.cluster.weight_messages === 96
  && fixture.cluster.evidence_messages === 32
  && fixture.cluster.weights_identical_after_barrier === true
  && fixture.cluster.edge_dot_target === PAIR_DOT_TARGET
  && fixture.messages.every((message) => message.delivered && message.from !== message.to && near(message.edge_dot, PAIR_DOT_TARGET))
  && fixture.messages.filter((message) => message.kind === "weights").length === 96
  && fixture.messages.filter((message) => message.kind === "evidence").length === 32);

check("verification gate rejects every unverified probe and records peer commits",
  fixture.evidence_gate.pass === true
  && fixture.evidence_gate.unverified_blocked === true
  && fixture.evidence_gate.verified_committed === true
  && fixture.evidence_gate.strategy_mismatch_blocked === true
  && fixture.correctness.probes_offered === 160
  && fixture.correctness.probes_rejected === fixture.correctness.probes_offered
  && fixture.correctness.probe_rejection_rate === 1
  && fixture.tasks.length === 20
  && fixture.tasks.every((task) => task.probe_rejected && (task.seed === 53 || task.seed === 59))
  && fixture.final_pass.probes_rejected === fixture.final_pass.probes_offered
  && fixture.correctness.selector_agreements === fixture.tasks.filter((task) => task.selector_agreement).length
  && fixture.correctness.reference_output_agreements === fixture.tasks.filter((task) => task.reference_output_agreement).length
  && fixture.final_pass.selector_agreements === fixture.correctness.selector_agreements);

check("objective weights stay at the declared values",
  fixture.lambda === 1
  && fixture.mu === 1
  && fixture.objective_formula === "min_θ [ E_prediction + λ E_verification + μ C_computation ]");

check("comparability keeps the units apart",
  fixture.comparability.includes("Icarus Verilog")
  && fixture.comparability.includes("12.0")
  && fixture.comparability.includes("not directly comparable")
  && fixture.comparability.includes("Node/TypeScript")
  && fixture.comparability.includes(CRITICAL_PATH_LABEL)
  && fixture.comparison.operation_count_ratios.note.includes("not a hardware speedup"));

check("power, physical validation, and the acquisition gate stay unmet",
  fixture.power === "needs real board"
  && fixture.physical_validation === "not yet physically validated"
  && fixture.physical_fpga_or_chip_validation_claimed === false
  && fixture.acquisition_gate.status_line === "LOCKED"
  && fixture.acquisition_gate.met_count === 0
  && fixture.acquisition_gate.condition_count === 5
  && fixture.automatic_charging === false
  && fixture.contains_phi === false
  && fixture.clinical_claims === false);
check("replay command is the npm script",
  fixture.replay.command === CLUSTER_REPLAY_COMMAND
  && fixture.replay.check === CLUSTER_CHECK_COMMAND
  && fixture.replay.fixture === CLUSTER_FIXTURE_PATH);

const routeOps = new OpCounter();
const routed = [0, 1, 2, 3].map((slot) => new TetrahedralCell(`route-${slot}`));
const routedCluster = new TetrahedralCluster([routed[0]!, routed[1]!, routed[2]!, routed[3]!]);
const routedMessage = routedCluster.route(0, 1, "edge-check", routeOps);
check("a directed route counts 8 coordination operations and no base operations",
  routeOps.coordination === ROUTE_COORDINATION_OPS
  && ROUTE_COORDINATION_OPS === 8
  && routeOps.base === 0
  && routeOps.verification === 0
  && routed[1]!.inbox.length === 1
  && routed[1]!.inbox[0]?.body === "edge-check"
  && near(routedMessage.edge_dot, PAIR_DOT_TARGET));

const meanOps = new OpCounter();
const learner = new TetrahedralCell("mean-check");
const mean = learner.adoptMean([
  { "event-driven": [4, 0, 0], "n4-full-scan": [0, 0, 0], hybrid: [0, 0, 0] },
  { "event-driven": [0, 0, 0], "n4-full-scan": [0, 0, 0], hybrid: [0, 0, 0] },
  { "event-driven": [0, 0, 0], "n4-full-scan": [0, 0, 0], hybrid: [0, 0, 0] },
  { "event-driven": [0, 0, 0], "n4-full-scan": [0, 0, 0], hybrid: [0, 0, 0] },
], meanOps);
check("the four-snapshot mean counts 36 coordination operations",
  meanOps.coordination === 36 && meanOps.base === 0 && mean["event-driven"][0] === 1 && mean["event-driven"][1] === 0);

const proof = read("src/app/workbench/compute-proof/page.tsx");
const universal = read("src/app/workbench/universal-improvement/page.tsx");
const home = read("src/app/page.tsx");
const section = read("src/components/capability/TetrahedralClusterSection.tsx");
const diagram = read("src/components/capability/MultiscaleComputeHierarchy.tsx");
const win = read("src/components/capability/VerifiedComputeWin.tsx");
check("compute-proof features the win, the hierarchy, and the cluster table",
  proof.includes("<VerifiedComputeWin")
  && proof.includes("<MultiscaleComputeHierarchy")
  && proof.includes("<TetrahedralClusterSection")
  && proof.includes("<TetrahedralCellSection")
  && proof.includes("<AdaptiveComputeV03Proof")
  && proof.includes("<WiringStatus")
  && proof.includes("<LicensingNotice")
  && !proof.includes("use client"));
check("universal improvement keeps history and adds the cluster summary",
  universal.includes("<TetrahedralCellSection")
  && universal.includes("<TetrahedralClusterSection")
  && universal.includes('variant="summary"')
  && universal.includes("<AdaptiveModelDiscovery")
  && universal.includes("<SiliconRoboticsTransfer")
  && universal.includes("<SiliconRoboticsTransferV2")
  && universal.includes("<FeatureSelectedTransfer")
  && !universal.includes("use client"));
check("homepage links the Multiscale Aethel Compute view",
  home.includes("<VerifiedComputeWin")
  && win.includes('href="/workbench/compute-proof#multiscale-aethel-compute"')
  && win.includes("Multiscale Aethel Compute")
  && win.includes("4D-SCP v0.3")
  && win.includes("bit-exact")
  && !win.includes("use client"));
check("the hierarchy uses Scale and the required caption",
  diagram.includes("SCALE 1 — CELL")
  && diagram.includes("Tetrahedral Cell")
  && diagram.includes("SCALE 2 — CLUSTER")
  && diagram.includes("4-Cell Cluster")
  && diagram.includes("SCALE 3 — RECURSIVE")
  && diagram.includes("16-Cell Recursive Cluster + Adaptive Scaling")
  && diagram.includes("SCALE 4 — PROPOSED")
  && diagram.includes("Proposed Global / Extended Hierarchy")
  && diagram.includes("CELL A")
  && diagram.includes("CELL B")
  && diagram.includes("CELL C")
  && diagram.includes("CELL D")
  && diagram.includes("Tetrahedral processing unit")
  && diagram.includes("4 channels")
  && diagram.includes('data-scale="1"')
  && diagram.includes('data-scale="2"')
  && diagram.includes('data-scale="3"')
  && diagram.includes('data-scale="4"')
  && diagram.includes("Conceptual hierarchy. The higher levels are proposed extensions, not all completed or performance-validated.")
  && diagram.includes("Not the Level 4 plant")
  && diagram.includes("⇅")
  && !diagram.includes("use client"));
check("the cluster section shows both totals, the critical-path label, and the unit boundary",
  section.includes("Coordination operations (coordination overhead)")
  && section.includes("Sequential total operations (includes coordination overhead)")
  && section.includes("Critical-path per-cell operations")
  && section.includes("{report.critical_path_label}")
  && section.includes("not directly comparable")
  && section.includes("needs real board")
  && section.includes("LOCKED, 0 of 5")
  && section.includes("No automatic charging")
  && section.includes("No PHI")
  && section.includes("No clinical claims")
  && section.includes("Clinical validation and privacy safeguards are essential")
  && section.includes("Not a challenge to or replacement for Google")
  && section.includes("hardware-simulation microseconds")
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

const tetraImport = /from\s+["'][^"']*tetrahedral|import\s*\(\s*["'][^"']*tetrahedral|require\s*\(\s*["'][^"']*tetrahedral/;
const routeFile = /\/(page|route)\.(tsx|ts|jsx|js)$/;
const importers: string[] = [];
for (const rel of [...walk("src/app").filter((item) => routeFile.test(item)), ...walk("src/lib/level4")]) {
  if (tetraImport.test(read(rel))) importers.push(rel);
}
check("no production route or Level 4 file imports a tetrahedral module", importers.length === 0, importers.join(", "));
check("engine barrel does not export the tetrahedral cluster", !read("src/lib/capability/engine/index.ts").includes("tetrahedral"));

const tier = String.fromCharCode(76, 97, 121, 101, 114);
const tierWord = new RegExp(`\\b${tier}\\b`, "i");
const surfaces = [
  ...walk("src/lib/capability/engine/tetrahedral"),
  "scripts/tetrahedral-cluster-benchmark.ts",
  "scripts/check-tetrahedral-cluster.ts",
  "src/components/capability/MultiscaleComputeHierarchy.tsx",
  "src/components/capability/VerifiedComputeWin.tsx",
  "src/components/capability/TetrahedralClusterSection.tsx",
  "src/app/page.tsx",
  "src/app/workbench/compute-proof/page.tsx",
  "src/app/workbench/universal-improvement/page.tsx",
  "package.json",
  CLUSTER_FIXTURE_PATH,
];
const tierHits: string[] = [];
for (const rel of surfaces) {
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line)) tierHits.push(`${rel}:${index + 1}`);
  });
}
check("forbidden tier word is absent from the cluster surfaces", tierHits.length === 0, tierHits.join(", "));

const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package scripts are wired",
  pkg.scripts?.["tetrahedral:cluster-benchmark"]?.includes("scripts/tetrahedral-cluster-benchmark.ts") === true
  && pkg.scripts?.["check:tetrahedral-cluster"]?.includes("scripts/check-tetrahedral-cluster.ts") === true
  && pkg.scripts?.["check:tetrahedral-cell"]?.includes("scripts/check-tetrahedral-cell.ts") === true);

const untouched = [
  "src/lib/level4",
  "src/app/api",
  "hw",
  "fixtures/capability/tetrahedral-cell-v1.json",
  SOURCE_FIXTURE,
  "fixtures/capability/adaptive-compute-v02.json",
];
const dirty = untouched.filter((rel) => execFileSync("git", ["diff", "--name-only", "origin/main", "--", rel], { cwd: root, encoding: "utf8" }).trim() !== "");
check("Level 4, API routes, RTL, the v0.3 fixture, and the one-cell fixture are untouched versus main", dirty.length === 0, dirty.join(", "));

if (failed) {
  console.log(`FAIL check-tetrahedral-cluster (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-tetrahedral-cluster (${n} checks)`);

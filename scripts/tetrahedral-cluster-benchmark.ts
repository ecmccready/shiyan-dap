/**
 * Regenerates fixtures/capability/tetrahedral-cluster-l2-v1.json.
 * Deterministic fields match byte-for-byte on repeat runs.
 * Host elapsed time is printed and is not written into the fixture.
 *
 * Run: npm run tetrahedral:cluster-benchmark
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { CLUSTER_FIXTURE_PATH, buildTetrahedralClusterFixture } from "../src/lib/capability/engine/tetrahedral/cluster-benchmark";

const root = resolve(join(import.meta.dirname, ".."));
const started = process.hrtime.bigint();
const built = buildTetrahedralClusterFixture(root);
const elapsedNs = process.hrtime.bigint() - started;
const out = join(root, CLUSTER_FIXTURE_PATH);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, built.text);
const report = JSON.parse(built.text) as {
  status: string;
  source: { fixture_sha256: string };
  one_cell_fixture: { fixture_sha256: string };
  experiment: {
    base_operations: number;
    verification_operations: number;
    coordination_operations: number;
    coordination_overhead_percent: number;
    sequential_total_operations: number;
    critical_path_per_cell_operations: number;
  };
  final_pass: {
    E_prediction: number;
    E_verification: number;
    C_computation: number;
    selector_agreements: number;
    probes_offered: number;
    probe_rejection_rate: number;
    objective: number;
  };
  correctness: { reference_output_agreements: number; tasks: number; probe_rejection_rate: number };
  comparison: {
    one_cell: { sequential_total_operations: number; critical_path_per_cell_operations: number };
    operation_count_ratios: { sequential_total_cluster_over_one_cell: number; critical_path_cluster_over_one_cell_sequential: number };
  };
  convergence: { reached_frozen_selector: boolean; final_E_prediction: number; improved_steps: number };
  virtual_chip: { suite_wall_us_6: number };
  fixture_sha256: string;
};
console.log(report.status);
console.log(`source_sha256 ${report.source.fixture_sha256}`);
console.log(`one_cell_sha256 ${report.one_cell_fixture.fixture_sha256}`);
console.log(`virtual_chip_suite_wall_us_6 ${report.virtual_chip.suite_wall_us_6}`);
console.log(`one_cell_sequential ${report.comparison.one_cell.sequential_total_operations}`);
console.log(`one_cell_critical_path ${report.comparison.one_cell.critical_path_per_cell_operations}`);
console.log(`cluster_base ${report.experiment.base_operations}`);
console.log(`cluster_verification ${report.experiment.verification_operations}`);
console.log(`cluster_coordination ${report.experiment.coordination_operations}`);
console.log(`cluster_coordination_overhead_percent ${report.experiment.coordination_overhead_percent}`);
console.log(`cluster_sequential ${report.experiment.sequential_total_operations}`);
console.log(`cluster_critical_path ${report.experiment.critical_path_per_cell_operations}`);
console.log(`ratio_sequential ${report.comparison.operation_count_ratios.sequential_total_cluster_over_one_cell}`);
console.log(`ratio_critical_path ${report.comparison.operation_count_ratios.critical_path_cluster_over_one_cell_sequential}`);
console.log(`final_E_prediction ${report.final_pass.E_prediction}`);
console.log(`final_E_verification ${report.final_pass.E_verification}`);
console.log(`final_C_computation ${report.final_pass.C_computation}`);
console.log(`final_objective ${report.final_pass.objective}`);
console.log(`final_selector ${report.final_pass.selector_agreements}/${report.final_pass.probes_offered}`);
console.log(`final_probe_rejection_rate ${report.final_pass.probe_rejection_rate}`);
console.log(`reference_output_agreements ${report.correctness.reference_output_agreements}/${report.correctness.tasks}`);
console.log(`experiment_probe_rejection_rate ${report.correctness.probe_rejection_rate}`);
console.log(`reached_frozen_selector ${report.convergence.reached_frozen_selector}`);
console.log(`improved_steps ${report.convergence.improved_steps}`);
console.log(`fixture_sha256 ${report.fixture_sha256}`);
console.error(`host_elapsed_ns ${elapsedNs.toString()} (not stored; not stable; not hardware-simulation microseconds)`);
console.log(`wrote ${CLUSTER_FIXTURE_PATH}`);

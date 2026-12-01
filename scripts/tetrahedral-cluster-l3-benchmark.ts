/**
 * Regenerates fixtures/capability/tetrahedral-cluster-l3-v1.json.
 * Deterministic fields match byte-for-byte on repeat runs.
 * Host elapsed time is printed and is not written into the fixture.
 *
 * Run: npm run tetrahedral:cluster-l3-benchmark
 */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { LEVEL3_FIXTURE_PATH, buildTetrahedralLevel3Fixture } from "../src/lib/capability/engine/tetrahedral/level3-benchmark";

const root = resolve(join(import.meta.dirname, ".."));
const started = process.hrtime.bigint();
const built = buildTetrahedralLevel3Fixture(root);
const elapsedNs = process.hrtime.bigint() - started;
const out = join(root, LEVEL3_FIXTURE_PATH);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, built.text);
const fileSha = createHash("sha256").update(built.text).digest("hex");
const report = JSON.parse(built.text) as {
  status: string;
  experiment: {
    base_operations: number;
    verification_operations: number;
    local_verification_operations: number;
    intra_cluster_verification_operations: number;
    inter_cluster_verification_operations: number;
    coordination_operations: number;
    level2_intra_cluster_coordination_operations: number;
    level3_inter_cluster_coordination_operations: number;
    coordination_overhead_percent: number;
    level2_coordination_overhead_percent: number;
    level3_coordination_overhead_percent: number;
    sequential_total_operations: number;
    modeled_parallel_critical_path_operations: number;
  };
  final_pass: {
    E_prediction: number;
    E_verification: number;
    C_computation: number;
    objective: number;
    selector_agreements: number;
    measured_best_agreements: number;
    reference_output_agreements: number;
    probes_offered: number;
    probes_rejected: number;
    intra_probes_rejected: number;
    sequential_total_operations: number;
    modeled_parallel_critical_path_operations: number;
    coordination_operations: number;
    level2_intra_cluster_coordination_operations: number;
    level3_inter_cluster_coordination_operations: number;
  };
  comparison: {
    level_1: { sequential_total_operations: number; critical_path_operations: number; final_pass: { selector_agreements: number; tasks: number; probes_rejected: number; E_prediction: number } };
    level_2: { sequential_total_operations: number; critical_path_operations: number; coordination_operations: number; final_pass: { selector_agreements: number; tasks: number; probes_rejected: number; E_prediction: number } };
    operation_count_ratios: Record<string, number | string>;
  };
  convergence: { reached_frozen_selector: boolean; final_E_prediction: number; improved_steps: number; E_prediction_by_pass: number[] };
  virtual_chip: {
    held_out_suite: { adaptive_wall_us_6: number; always_hybrid_wall_us_6: number; bit_exact_tasks: number; tasks: number };
    addrw12_full_replacement: { cells: { workload: string; seed: number; cycles: number; wall_us_6: number }[] };
  };
  fixture_sha256: string;
};
const ratios = report.comparison.operation_count_ratios;
console.log(report.status);
console.log(`body_sha256 ${report.fixture_sha256}`);
console.log(`file_sha256 ${fileSha}`);
console.log(`level1_sequential ${report.comparison.level_1.sequential_total_operations}`);
console.log(`level1_critical ${report.comparison.level_1.critical_path_operations}`);
console.log(`level2_sequential ${report.comparison.level_2.sequential_total_operations}`);
console.log(`level2_critical ${report.comparison.level_2.critical_path_operations}`);
console.log(`level2_coordination ${report.comparison.level_2.coordination_operations}`);
console.log(`level3_base ${report.experiment.base_operations}`);
console.log(`level3_verification ${report.experiment.verification_operations}`);
console.log(`level3_verification_local ${report.experiment.local_verification_operations}`);
console.log(`level3_verification_intra ${report.experiment.intra_cluster_verification_operations}`);
console.log(`level3_verification_inter ${report.experiment.inter_cluster_verification_operations}`);
console.log(`level3_coordination ${report.experiment.coordination_operations}`);
console.log(`level3_coordination_l2 ${report.experiment.level2_intra_cluster_coordination_operations}`);
console.log(`level3_coordination_l3 ${report.experiment.level3_inter_cluster_coordination_operations}`);
console.log(`level3_coordination_overhead_percent ${report.experiment.coordination_overhead_percent}`);
console.log(`level3_l2_overhead_percent ${report.experiment.level2_coordination_overhead_percent}`);
console.log(`level3_l3_overhead_percent ${report.experiment.level3_coordination_overhead_percent}`);
console.log(`level3_sequential ${report.experiment.sequential_total_operations}`);
console.log(`level3_critical ${report.experiment.modeled_parallel_critical_path_operations}`);
console.log(`ratio_sequential_l2_l1 ${ratios.sequential_level_2_over_level_1}`);
console.log(`ratio_sequential_l3_l1 ${ratios.sequential_level_3_over_level_1}`);
console.log(`ratio_sequential_l3_l2 ${ratios.sequential_level_3_over_level_2}`);
console.log(`ratio_critical_l2_l1 ${ratios.critical_path_level_2_over_level_1}`);
console.log(`ratio_critical_l3_l1 ${ratios.critical_path_level_3_over_level_1}`);
console.log(`ratio_critical_l3_l2 ${ratios.critical_path_level_3_over_level_2}`);
console.log(`final_E_prediction ${report.final_pass.E_prediction}`);
console.log(`final_E_verification ${report.final_pass.E_verification}`);
console.log(`final_C_computation ${report.final_pass.C_computation}`);
console.log(`final_objective ${report.final_pass.objective}`);
console.log(`final_sequential ${report.final_pass.sequential_total_operations}`);
console.log(`final_critical ${report.final_pass.modeled_parallel_critical_path_operations}`);
console.log(`final_coordination ${report.final_pass.coordination_operations}`);
console.log(`final_coordination_l2 ${report.final_pass.level2_intra_cluster_coordination_operations}`);
console.log(`final_coordination_l3 ${report.final_pass.level3_inter_cluster_coordination_operations}`);
console.log(`final_selector ${report.final_pass.selector_agreements}/${report.final_pass.probes_offered}`);
console.log(`final_measured_best ${report.final_pass.measured_best_agreements}/${report.final_pass.probes_offered}`);
console.log(`final_reference ${report.final_pass.reference_output_agreements}/${report.final_pass.probes_offered}`);
console.log(`final_probes ${report.final_pass.probes_rejected}/${report.final_pass.probes_offered}`);
console.log(`final_intra_probes ${report.final_pass.intra_probes_rejected}/${report.final_pass.probes_offered}`);
console.log(`E_prediction_by_pass ${report.convergence.E_prediction_by_pass.join(",")}`);
console.log(`reached_frozen_selector ${report.convergence.reached_frozen_selector}`);
console.log(`improved_steps ${report.convergence.improved_steps}`);
console.log(`suite_wall_us_6 ${report.virtual_chip.held_out_suite.adaptive_wall_us_6}`);
console.log(`always_hybrid_wall_us_6 ${report.virtual_chip.held_out_suite.always_hybrid_wall_us_6}`);
console.log(`bit_exact ${report.virtual_chip.held_out_suite.bit_exact_tasks}/${report.virtual_chip.held_out_suite.tasks}`);
for (const cell of report.virtual_chip.addrw12_full_replacement.cells) {
  console.log(`addrw12 ${cell.workload} seed ${cell.seed} cycles ${cell.cycles} wall_us_6 ${cell.wall_us_6}`);
}
console.log(`level1_final_selector ${report.comparison.level_1.final_pass.selector_agreements}/${report.comparison.level_1.final_pass.tasks}`);
console.log(`level2_final_selector ${report.comparison.level_2.final_pass.selector_agreements}/${report.comparison.level_2.final_pass.tasks}`);
console.error(`host_elapsed_ns ${elapsedNs.toString()} (not stored; not stable; not hardware-simulation microseconds)`);
console.log(`wrote ${LEVEL3_FIXTURE_PATH}`);

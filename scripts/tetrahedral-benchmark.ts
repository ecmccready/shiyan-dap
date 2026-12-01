/**
 * Regenerates fixtures/capability/tetrahedral-cell-v1.json.
 * Deterministic fields match byte-for-byte on repeat runs.
 * Host elapsed time is printed and is not written into the fixture.
 *
 * Run: npm run tetrahedral:benchmark
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { FIXTURE_PATH, buildTetrahedralFixture } from "../src/lib/capability/engine/tetrahedral/index";

const root = resolve(join(import.meta.dirname, ".."));
const started = process.hrtime.bigint();
const built = buildTetrahedralFixture(root);
const elapsedNs = process.hrtime.bigint() - started;
const out = join(root, FIXTURE_PATH);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, built.text);
const report = JSON.parse(built.text) as {
  status: string;
  geometry: { vector_sha256: string; angle_degrees: number; pass: boolean };
  source: { fixture_sha256: string };
  correctness: { reference_output_agreements: number; tasks: number };
  tetrahedral_cell: {
    final_pass: { E_prediction: number; E_verification: number; C_computation: number; verification_operations: number; verification_overhead_percent: number; objective: number };
    minimizing_pass: { pass: number; objective: number };
  };
  virtual_chip: { suite_wall_us: number; throughput_tasks_per_microsecond: number };
  fixture_sha256: string;
};
console.log(report.status);
console.log(`vector_sha256 ${report.geometry.vector_sha256}`);
console.log(`angle_degrees ${report.geometry.angle_degrees}`);
console.log(`geometry_pass ${report.geometry.pass}`);
console.log(`source_sha256 ${report.source.fixture_sha256}`);
console.log(`virtual_chip_suite_wall_us ${report.virtual_chip.suite_wall_us}`);
console.log(`virtual_chip_throughput_tasks_per_us ${report.virtual_chip.throughput_tasks_per_microsecond}`);
console.log(`final_E_prediction ${report.tetrahedral_cell.final_pass.E_prediction}`);
console.log(`final_E_verification ${report.tetrahedral_cell.final_pass.E_verification}`);
console.log(`final_C_computation ${report.tetrahedral_cell.final_pass.C_computation}`);
console.log(`final_verification_operations ${report.tetrahedral_cell.final_pass.verification_operations}`);
console.log(`final_verification_overhead_percent ${report.tetrahedral_cell.final_pass.verification_overhead_percent}`);
console.log(`final_objective ${report.tetrahedral_cell.final_pass.objective}`);
console.log(`minimizing_pass ${report.tetrahedral_cell.minimizing_pass.pass} objective ${report.tetrahedral_cell.minimizing_pass.objective}`);
console.log(`reference_output_agreements ${report.correctness.reference_output_agreements}/${report.correctness.tasks}`);
console.log(`fixture_sha256 ${report.fixture_sha256}`);
console.error(`host_elapsed_ns ${elapsedNs.toString()} (not stored; not stable; not hardware-simulation microseconds)`);
console.log(`wrote ${FIXTURE_PATH}`);

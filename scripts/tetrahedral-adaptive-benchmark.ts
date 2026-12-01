/**
 * Regenerates fixtures/capability/tetrahedral-adaptive-v1.json.
 * Host elapsed time is printed and is not written into the fixture.
 *
 * Run: npm run tetrahedral:adaptive-benchmark
 */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { ADAPTIVE_FIXTURE_PATH, buildTetrahedralAdaptiveFixture } from "../src/lib/capability/engine/tetrahedral/adaptive-benchmark";

const root = resolve(join(import.meta.dirname, ".."));
const started = process.hrtime.bigint();
const built = buildTetrahedralAdaptiveFixture(root);
const elapsedNs = process.hrtime.bigint() - started;
const out = join(root, ADAPTIVE_FIXTURE_PATH);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, built.text);
const fileSha = createHash("sha256").update(built.text).digest("hex");
const report = JSON.parse(built.text) as {
  status: string;
  fixture_sha256: string;
  distribution: {
    initial_depth: Record<string, number>;
    final_depth: Record<string, number>;
    actions: Record<string, number>;
  };
  final_pass: {
    E_prediction: number;
    E_verification: number;
    C_computation: number;
    selector_agreements: number;
    reference_output_agreements: number;
    probes_rejected: number;
    verified_useful_outcomes: number;
    tasks: number;
  };
  experiment: {
    base_operations: number;
    verification_operations: number;
    coordination_operations: number;
    sequential_total_operations: number;
    modeled_parallel_critical_path_operations: number;
  };
  comparison: {
    cost_per_verified_outcome: Record<string, {
      sequential_cost_per_verified_outcome: number | null;
      critical_path_cost_per_verified_outcome: number | null;
      verified_useful_outcomes: number;
      sequential_operations: number;
    }>;
  };
};
console.log(report.status);
console.log(`body_sha256 ${report.fixture_sha256}`);
console.log(`file_sha256 ${fileSha}`);
console.log(`initial ${JSON.stringify(report.distribution.initial_depth)}`);
console.log(`final ${JSON.stringify(report.distribution.final_depth)}`);
console.log(`actions ${JSON.stringify(report.distribution.actions)}`);
console.log(`adaptive_sequential ${report.experiment.sequential_total_operations}`);
console.log(`adaptive_critical ${report.experiment.modeled_parallel_critical_path_operations}`);
console.log(`adaptive_base ${report.experiment.base_operations}`);
console.log(`adaptive_verification ${report.experiment.verification_operations}`);
console.log(`adaptive_coordination ${report.experiment.coordination_operations}`);
console.log(`final_E_prediction ${report.final_pass.E_prediction}`);
console.log(`final_E_verification ${report.final_pass.E_verification}`);
console.log(`final_C ${report.final_pass.C_computation}`);
console.log(`selector ${report.final_pass.selector_agreements}/${report.final_pass.tasks}`);
console.log(`reference ${report.final_pass.reference_output_agreements}/${report.final_pass.tasks}`);
console.log(`probes ${report.final_pass.probes_rejected}/${report.final_pass.tasks}`);
console.log(`verified_useful ${report.final_pass.verified_useful_outcomes}`);
for (const [name, cost] of Object.entries(report.comparison.cost_per_verified_outcome)) {
  console.log(`cost ${name} sequential ${cost.sequential_cost_per_verified_outcome} critical ${cost.critical_path_cost_per_verified_outcome} verified ${cost.verified_useful_outcomes} ops ${cost.sequential_operations}`);
}
console.error(`host_elapsed_ns ${elapsedNs.toString()} (not stored; not stable; not hardware-simulation microseconds)`);
console.log(`wrote ${ADAPTIVE_FIXTURE_PATH}`);

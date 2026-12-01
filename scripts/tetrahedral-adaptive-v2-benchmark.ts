/**
 * Regenerates fixtures/capability/tetrahedral-adaptive-v2.json.
 * The preregistration hash is fixed before the fresh seeds run.
 * Host elapsed time is printed and is not written into the fixture.
 *
 * Run: npm run tetrahedral:adaptive-v2-benchmark
 */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { ADAPTIVE_V2_FIXTURE_PATH, buildTetrahedralAdaptiveV2Fixture } from "../src/lib/capability/engine/tetrahedral/adaptive-v2-benchmark";

const root = resolve(join(import.meta.dirname, ".."));
const started = process.hrtime.bigint();
const built = buildTetrahedralAdaptiveV2Fixture(root);
const elapsedNs = process.hrtime.bigint() - started;
const out = join(root, ADAPTIVE_V2_FIXTURE_PATH);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, built.text);
const fileSha = createHash("sha256").update(built.text).digest("hex");
const report = JSON.parse(built.text) as {
  status: string;
  fixture_sha256: string;
  preregistrationHash: string;
  success: { verdict: string; reason: string };
  coordination_reduction: {
    before: { coordination_operations: number; overhead_percent: number };
    after: { coordination_operations: number; overhead_percent: number };
    coordination_reduction_percent: number;
    probes_rejected: number;
  };
  continuity: {
    adaptive_v2: { sequential_total_operations: number; verified_useful_outcomes: number; sequential_operations_per_verified_useful_outcome: number | null };
    distribution: { initial_depth: Record<string, number>; final_depth: Record<string, number>; actions: Record<string, number> };
  };
  fresh: {
    seeds: number[];
    tasks: number;
    adaptive_v2: { sequential_total_operations: number; verified_useful_outcomes: number; sequential_operations_per_verified_useful_outcome: number | null; probes_rejected: number };
    fixed_level_2: { sequential_operations_per_verified_useful_outcome: number | null; verified_useful_outcomes: number };
  };
};
console.log(report.status);
console.log(`verdict ${report.success.verdict}`);
console.log(report.success.reason);
console.log(`preregistration ${report.preregistrationHash}`);
console.log(`body_sha256 ${report.fixture_sha256}`);
console.log(`file_sha256 ${fileSha}`);
console.log(`coordination ${report.coordination_reduction.before.coordination_operations} -> ${report.coordination_reduction.after.coordination_operations} (${report.coordination_reduction.coordination_reduction_percent}% removed, overhead ${report.coordination_reduction.before.overhead_percent}% -> ${report.coordination_reduction.after.overhead_percent}%)`);
console.log(`probes ${report.coordination_reduction.probes_rejected}`);
console.log(`continuity distribution initial ${JSON.stringify(report.continuity.distribution.initial_depth)} final ${JSON.stringify(report.continuity.distribution.final_depth)} actions ${JSON.stringify(report.continuity.distribution.actions)}`);
console.log(`continuity adaptive ${report.continuity.adaptive_v2.verified_useful_outcomes} sequential ${report.continuity.adaptive_v2.sequential_total_operations} per outcome ${report.continuity.adaptive_v2.sequential_operations_per_verified_useful_outcome}`);
console.log(`fresh seeds ${report.fresh.seeds.join(",")} tasks ${report.fresh.tasks}`);
console.log(`fresh adaptive ${report.fresh.adaptive_v2.verified_useful_outcomes} probes ${report.fresh.adaptive_v2.probes_rejected} sequential ${report.fresh.adaptive_v2.sequential_total_operations} per outcome ${report.fresh.adaptive_v2.sequential_operations_per_verified_useful_outcome}`);
console.log(`fresh level 2 per outcome ${report.fresh.fixed_level_2.sequential_operations_per_verified_useful_outcome} verified ${report.fresh.fixed_level_2.verified_useful_outcomes}`);
console.error(`host_elapsed_ns ${elapsedNs.toString()} (not stored; not stable; not hardware-simulation microseconds)`);
console.log(`wrote ${ADAPTIVE_V2_FIXTURE_PATH}`);

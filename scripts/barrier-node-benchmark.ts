/**
 * Replay the BarrierNode v1 benchmark and write the frozen fixtures.
 * The preregistration is sealed inside the builder before either arm runs.
 * Run: npm run capability:barrier-node-benchmark
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { BARRIER_FIXTURE_PATH, BARRIER_PREREG_PATH, buildBarrierNodeV1Fixture } from "../src/lib/capability/engine/barrier-node-benchmark";

const root = join(import.meta.dirname, "..");
const built = buildBarrierNodeV1Fixture();
mkdirSync(dirname(join(root, BARRIER_FIXTURE_PATH)), { recursive: true });
writeFileSync(join(root, BARRIER_PREREG_PATH), built.preregText);
writeFileSync(join(root, BARRIER_FIXTURE_PATH), built.text);
const report = JSON.parse(built.text) as {
  verdict: string;
  leverageRatio: number | null;
  preregistrationHash: string;
  fixture_sha256: string;
  success: { reason: string; costs_counted: boolean };
  arms: Record<string, {
    verified_useful_outcomes: number;
    tasks: number;
    probes_rejected: number;
    sequential_total_operations: number;
    sequential_operations_per_verified_useful_outcome: number | null;
    base_operations: number;
    verification_operations: number;
    coordination_operations: number;
    memory_store_operations: number;
    memory_retrieve_operations: number;
    memory_verify_operations: number;
    barrier_loop_operations: number;
  }>;
  barrier: { modulated_count: number; fallback_count: number; reused_experience_count: number; candidate_x: number; iterations: number };
};
console.log(report.verdict);
console.log(report.success.reason);
console.log("leverage", report.leverageRatio);
console.log("costs", report.success.costs_counted);
for (const id of ["C", "E"]) {
  const arm = report.arms[id];
  if (!arm) continue;
  console.log(
    id,
    arm.verified_useful_outcomes, "/", arm.tasks,
    "probes", arm.probes_rejected,
    "seq", arm.sequential_total_operations,
    "per", arm.sequential_operations_per_verified_useful_outcome,
    "base", arm.base_operations,
    "ver", arm.verification_operations,
    "coord", arm.coordination_operations,
    "mem", arm.memory_store_operations, arm.memory_retrieve_operations, arm.memory_verify_operations,
    "barrier", arm.barrier_loop_operations,
  );
}
console.log("barrier", report.barrier);
console.log("prereg", report.preregistrationHash);
console.log("body", report.fixture_sha256);
console.log("file", built.fileSha256);
console.log("preregFile", built.preregFileSha256);

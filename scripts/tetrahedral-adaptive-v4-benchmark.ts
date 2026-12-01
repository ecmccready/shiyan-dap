/**
 * Replay the Adaptive v4 verified-memory benchmark and write the frozen fixtures.
 * The preregistration is sealed inside the builder before the four arms run.
 * Run: npm run tetrahedral:adaptive-v4-benchmark
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { ADAPTIVE_V4_FIXTURE_PATH, ADAPTIVE_V4_PREREG_PATH, buildTetrahedralAdaptiveV4Fixture } from "../src/lib/capability/engine/tetrahedral/adaptive-v4-benchmark";

const root = join(import.meta.dirname, "..");
const built = buildTetrahedralAdaptiveV4Fixture();
mkdirSync(dirname(join(root, ADAPTIVE_V4_FIXTURE_PATH)), { recursive: true });
writeFileSync(join(root, ADAPTIVE_V4_PREREG_PATH), built.preregText);
writeFileSync(join(root, ADAPTIVE_V4_FIXTURE_PATH), built.text);
const report = JSON.parse(built.text) as {
  verdict: string;
  leverageRatio: number | null;
  preregistrationHash: string;
  fixture_sha256: string;
  success: { reason: string };
  arms: Record<string, {
    verified_useful_outcomes: number;
    tasks: number;
    probes_rejected: number;
    sequential_total_operations: number;
    sequential_operations_per_verified_useful_outcome: number | null;
    memory_store_operations: number;
    memory_retrieve_operations: number;
    memory_verify_operations: number;
    early_half: { sequential_operations: number; sequential_operations_per_verified_useful_outcome: number | null; reused_experience: number };
    late_half: { sequential_operations: number; sequential_operations_per_verified_useful_outcome: number | null; reused_experience: number };
  }>;
  memory: { reused_experience_count: number; reused_experience_rate: number; stored_experience_count: number; fallback_count: number };
};
console.log(report.verdict);
console.log(report.success.reason);
console.log("leverage", report.leverageRatio);
for (const id of ["A", "B", "C", "D"]) {
  const arm = report.arms[id];
  if (!arm) continue;
  console.log(id, arm.verified_useful_outcomes, "/", arm.tasks, "probes", arm.probes_rejected, "seq", arm.sequential_total_operations, "per", arm.sequential_operations_per_verified_useful_outcome, "mem", arm.memory_store_operations, arm.memory_retrieve_operations, arm.memory_verify_operations);
  console.log("  early", arm.early_half.sequential_operations, arm.early_half.sequential_operations_per_verified_useful_outcome, "reused", arm.early_half.reused_experience);
  console.log("  late", arm.late_half.sequential_operations, arm.late_half.sequential_operations_per_verified_useful_outcome, "reused", arm.late_half.reused_experience);
}
console.log("memory", report.memory);
console.log("prereg", report.preregistrationHash);
console.log("body", report.fixture_sha256);
console.log("file", built.fileSha256);
console.log("preregFile", built.preregFileSha256);

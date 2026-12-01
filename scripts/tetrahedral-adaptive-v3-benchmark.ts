/**
 * Replay the Adaptive v3 multi-regime benchmark and write the frozen fixtures.
 * Run: npm run tetrahedral:adaptive-v3-benchmark
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { ADAPTIVE_V3_FIXTURE_PATH, ADAPTIVE_V3_PREREG_PATH, buildTetrahedralAdaptiveV3Fixture } from "../src/lib/capability/engine/tetrahedral/adaptive-v3-benchmark";

const root = join(import.meta.dirname, "..");
const built = buildTetrahedralAdaptiveV3Fixture();
mkdirSync(dirname(join(root, ADAPTIVE_V3_FIXTURE_PATH)), { recursive: true });
writeFileSync(join(root, ADAPTIVE_V3_PREREG_PATH), built.preregText);
writeFileSync(join(root, ADAPTIVE_V3_FIXTURE_PATH), built.text);
const report = JSON.parse(built.text) as {
  success: { verdict: string; reason: string };
  fixed_level_1: { verified_useful_outcomes: number; tasks: number; sequential_operations_per_verified_useful_outcome: number | null; sequential_total_operations: number; by_regime: Record<string, { verified_useful_outcomes: number; tasks: number }> };
  fixed_level_2: { verified_useful_outcomes: number; sequential_operations_per_verified_useful_outcome: number | null; sequential_total_operations: number; by_regime: Record<string, { verified_useful_outcomes: number; tasks: number }> };
  fixed_level_3: { verified_useful_outcomes: number; sequential_operations_per_verified_useful_outcome: number | null; sequential_total_operations: number; by_regime: Record<string, { verified_useful_outcomes: number; tasks: number }> };
  adaptive_v3: { verified_useful_outcomes: number; sequential_operations_per_verified_useful_outcome: number | null; sequential_total_operations: number; verified_useful_outcomes_per_1000_sequential_operations: number | null; probes_rejected: number; by_regime: Record<string, { verified_useful_outcomes: number; tasks: number }> };
  distribution: { initial_depth: Record<string, number>; final_depth: Record<string, number>; actions: Record<string, number>; aligned_with_beneficial_depth: number };
  preregistrationHash: string;
  fixture_sha256: string;
};
console.log(report.success.verdict);
console.log(report.success.reason);
console.log("distribution", report.distribution);
console.log("L1", report.fixed_level_1.verified_useful_outcomes, report.fixed_level_1.sequential_total_operations, report.fixed_level_1.sequential_operations_per_verified_useful_outcome, report.fixed_level_1.by_regime);
console.log("L2", report.fixed_level_2.verified_useful_outcomes, report.fixed_level_2.sequential_total_operations, report.fixed_level_2.sequential_operations_per_verified_useful_outcome, report.fixed_level_2.by_regime);
console.log("L3", report.fixed_level_3.verified_useful_outcomes, report.fixed_level_3.sequential_total_operations, report.fixed_level_3.sequential_operations_per_verified_useful_outcome, report.fixed_level_3.by_regime);
console.log("A3", report.adaptive_v3.verified_useful_outcomes, report.adaptive_v3.sequential_total_operations, report.adaptive_v3.sequential_operations_per_verified_useful_outcome, report.adaptive_v3.verified_useful_outcomes_per_1000_sequential_operations, report.adaptive_v3.by_regime);
console.log("prereg", report.preregistrationHash);
console.log("fixture", report.fixture_sha256);

/**
 * Seal the Virtual Silicon V0.7 pre-registration, then run both arms.
 * The hash is sealed before any arm runs.
 * Run: npm run virtual-silicon:v0.7-benchmark
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  V07_FIXTURE_PATH,
  V07_PREREG_PATH,
  buildVirtualSiliconV07Fixture,
  sealVirtualSiliconV07Preregistration,
} from "../src/lib/capability/engine/virtual-silicon/benchmark-v07";

const root = join(import.meta.dirname, "..");
const sealed = sealVirtualSiliconV07Preregistration();
mkdirSync(dirname(join(root, V07_PREREG_PATH)), { recursive: true });
writeFileSync(join(root, V07_PREREG_PATH), sealed.text);
console.log("preregistration sealed", sealed.hash);

const built = buildVirtualSiliconV07Fixture();
if (built.preregText !== sealed.text || built.preregHash !== sealed.hash) {
  throw new Error("preregistration changed after it was sealed");
}
writeFileSync(join(root, V07_FIXTURE_PATH), built.text);

const report = JSON.parse(built.text) as {
  preregistrationHash: string;
  fixture_sha256: string;
  verdict: string;
  fresh_seeds: number[];
  bound: { numerator: number; denominator: number; declared_flat_ops_per_task: number; declared_hierarchical_ops_per_task: number };
  question: { id: string; verdict: string; failing_workloads: string[] };
  aggregate: {
    tasks: number;
    ratio: number;
    bound_test: string;
    bound_passed: boolean;
    correct: boolean;
    flat: { totalOps: number; opsPerVerifiedOutcome: number; interLevelMessages: number; interLevelOps: number; verifiedOutcomes: number };
    hierarchical: { totalOps: number; opsPerVerifiedOutcome: number; interLevelMessages: number; interLevelOps: number; verifiedOutcomes: number };
  };
  workloads: Array<{
    id: string;
    tasks: number;
    bound_test: string;
    passed: boolean;
    correct: boolean;
    arms: Array<{ id: string; totalOps: number; opsPerVerifiedOutcome: number; verifiedRatio: string; bitExactRatio: string; probeRatio: string; interLevelMessages: number; interLevelOps: number }>;
  }>;
};

console.log("verdict", report.verdict, report.question.id, "failing", report.question.failing_workloads.join(",") || "none");
console.log("bound", `${report.bound.numerator}/${report.bound.denominator}`, "declared", report.bound.declared_flat_ops_per_task, report.bound.declared_hierarchical_ops_per_task);
console.log("aggregate", report.aggregate.bound_test, "ratio", report.aggregate.ratio, "correct", report.aggregate.correct, "passed", report.aggregate.bound_passed);
console.log("flat", report.aggregate.flat.totalOps, "per", report.aggregate.flat.opsPerVerifiedOutcome, "messages", report.aggregate.flat.interLevelMessages, "ops", report.aggregate.flat.interLevelOps);
console.log("hierarchical", report.aggregate.hierarchical.totalOps, "per", report.aggregate.hierarchical.opsPerVerifiedOutcome, "messages", report.aggregate.hierarchical.interLevelMessages, "ops", report.aggregate.hierarchical.interLevelOps);
for (const workload of report.workloads) {
  console.log("workload", workload.id, "tasks", workload.tasks, "passed", workload.passed, "correct", workload.correct, workload.bound_test);
  for (const arm of workload.arms) {
    console.log(" ", arm.id, arm.totalOps, arm.opsPerVerifiedOutcome, arm.verifiedRatio, arm.bitExactRatio, arm.probeRatio, "msg", arm.interLevelMessages, "ilops", arm.interLevelOps);
  }
}
console.log("seeds", report.fresh_seeds.join(", "));
console.log("fixture", report.fixture_sha256);

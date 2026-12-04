/**
 * Seal the Virtual Silicon V0.8 pre-registration, then run both arms.
 * The hash is sealed before any arm runs.
 * Run: npm run virtual-silicon:v0.8-benchmark
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  V08_FIXTURE_PATH,
  V08_PREREG_PATH,
  buildVirtualSiliconV08Fixture,
  sealVirtualSiliconV08Preregistration,
} from "../src/lib/capability/engine/virtual-silicon/benchmark-v08";

const root = join(import.meta.dirname, "..");
const sealed = sealVirtualSiliconV08Preregistration();
mkdirSync(dirname(join(root, V08_PREREG_PATH)), { recursive: true });
writeFileSync(join(root, V08_PREREG_PATH), sealed.text);
console.log("preregistration sealed", sealed.hash);

const built = buildVirtualSiliconV08Fixture();
if (built.preregText !== sealed.text || built.preregHash !== sealed.hash) {
  throw new Error("preregistration changed after it was sealed");
}
writeFileSync(join(root, V08_FIXTURE_PATH), built.text);

const report = JSON.parse(built.text) as {
  preregistrationHash: string;
  fixture_sha256: string;
  verdict: string;
  fresh_seeds: number[];
  bound: { numerator: number; denominator: number };
  question: { id: string; verdict: string; failing_workloads: string[] };
  acceptance: Array<{ id: number; name: string; passed: boolean; detail: string }>;
  aggregate: {
    tasks: number;
    ratio: number | null;
    bound_test: string;
    bound_passed: boolean;
    correct: boolean;
    speedup_claimed: boolean;
    flat: { totalOps: number; opsPerVerifiedOutcome: number; interLevelMessages: number; interLevelOps: number; verifiedOutcomes: number };
    hierarchical: { totalOps: number; opsPerVerifiedOutcome: number; interLevelMessages: number; interLevelOps: number; verifiedOutcomes: number };
  };
  workloads: Array<{
    id: string;
    tasks: number;
    bound_test: string;
    passed: boolean;
    correct: boolean;
    levels: Array<{ level: number; flatOps: number; hierarchicalOps: number; flatInterLevelOps: number; hierarchicalInterLevelOps: number }>;
    arms: Array<{ id: string; totalOps: number; opsPerVerifiedOutcome: number; verifiedRatio: string; bitExactRatio: string; probeRatio: string; interLevelMessages: number; interLevelOps: number }>;
  }>;
};

console.log("verdict", report.verdict, report.question.id, "failing", report.question.failing_workloads.join(",") || "none");
console.log("bound", `${report.bound.numerator}/${report.bound.denominator}`);
console.log("aggregate", report.aggregate.bound_test, "ratio", report.aggregate.ratio, "correct", report.aggregate.correct, "passed", report.aggregate.bound_passed, "speedup", report.aggregate.speedup_claimed);
console.log("flat", report.aggregate.flat.totalOps, "per", report.aggregate.flat.opsPerVerifiedOutcome, "messages", report.aggregate.flat.interLevelMessages, "ops", report.aggregate.flat.interLevelOps);
console.log("hierarchical", report.aggregate.hierarchical.totalOps, "per", report.aggregate.hierarchical.opsPerVerifiedOutcome, "messages", report.aggregate.hierarchical.interLevelMessages, "ops", report.aggregate.hierarchical.interLevelOps);
for (const item of report.acceptance) console.log("acceptance", item.id, item.name, item.passed, item.detail);
for (const workload of report.workloads) {
  console.log("workload", workload.id, "tasks", workload.tasks, "passed", workload.passed, "correct", workload.correct, workload.bound_test);
  for (const arm of workload.arms) {
    console.log(" ", arm.id, arm.totalOps, arm.opsPerVerifiedOutcome, arm.verifiedRatio, arm.bitExactRatio, arm.probeRatio, "msg", arm.interLevelMessages, "ilops", arm.interLevelOps);
  }
  for (const level of workload.levels) {
    console.log("  level", level.level, "flat", level.flatOps, level.flatInterLevelOps, "hierarchical", level.hierarchicalOps, level.hierarchicalInterLevelOps);
  }
}
console.log("seeds", report.fresh_seeds.join(", "));
console.log("fixture", report.fixture_sha256);

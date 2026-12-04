/**
 * Seal the Virtual Silicon V0.6 pre-registration, then run the workload grid.
 * The hash is sealed before any arm runs.
 * Run: npm run virtual-silicon:v0.6-benchmark
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  V06_FIXTURE_PATH,
  V06_PREREG_PATH,
  buildVirtualSiliconV06Fixture,
  sealVirtualSiliconV06Preregistration,
} from "../src/lib/capability/engine/virtual-silicon/benchmark-v06";

const root = join(import.meta.dirname, "..");
const sealed = sealVirtualSiliconV06Preregistration();
mkdirSync(dirname(join(root, V06_PREREG_PATH)), { recursive: true });
writeFileSync(join(root, V06_PREREG_PATH), sealed.text);
console.log("preregistration sealed", sealed.hash);

const built = buildVirtualSiliconV06Fixture();
if (built.preregText !== sealed.text || built.preregHash !== sealed.hash) {
  throw new Error("preregistration changed after it was sealed");
}
writeFileSync(join(root, V06_FIXTURE_PATH), built.text);

const report = JSON.parse(built.text) as {
  preregistrationHash: string;
  fixture_sha256: string;
  questions: Array<{ id: string; verdict: string; failing_workloads: string[] }>;
  workloads: Array<{
    id: string;
    adaptive_mask: number;
    adaptive_bonds: string[];
    adaptive_retained: boolean;
    best_fixed_arm: string;
    arms: Array<{
      id: string;
      totalOps: number;
      opsPerVerifiedOutcome: number;
      verifiedRatio: string;
      bitExactMatches: number;
      totalCells: number;
      probesRejected: number;
      edgeNodeOps: number;
      communicationOps: number;
      hits: number;
      misses: number;
    }>;
  }>;
  aggregate: {
    best_fixed_arm: string;
    arms: Array<{ id: string; totalOps: number; opsPerVerifiedOutcome: number; edgeNodeOps: number; communicationOps: number; verifiedOutcomes: number }>;
  };
  strategy_memory: { retained: number; rejected: number; summary: string };
  fixed_point_rule: { choice: string; false_path_ops: number; true_path_ops: number; only_residue: number; identity_on_all_residues: boolean };
};

console.log("fixed-point", report.fixed_point_rule.choice, "false", report.fixed_point_rule.false_path_ops, "true", report.fixed_point_rule.true_path_ops, "only", report.fixed_point_rule.only_residue, "identity", report.fixed_point_rule.identity_on_all_residues);
for (const question of report.questions) {
  console.log(question.id, question.verdict, "failing", question.failing_workloads.join(",") || "none");
}
for (const workload of report.workloads) {
  console.log("workload", workload.id, "mask", workload.adaptive_mask, "bonds", workload.adaptive_bonds.join(",") || "none", "retained", workload.adaptive_retained, "best", workload.best_fixed_arm);
  for (const arm of workload.arms) {
    console.log(
      " ", arm.id,
      "total", arm.totalOps,
      "per", arm.opsPerVerifiedOutcome,
      "verified", arm.verifiedRatio,
      "exact", `${arm.bitExactMatches}/${arm.totalCells}`,
      "probes", arm.probesRejected,
      "node", arm.edgeNodeOps,
      "comm", arm.communicationOps,
      "hits", arm.hits,
      "misses", arm.misses,
    );
  }
}
console.log("aggregate best", report.aggregate.best_fixed_arm);
for (const arm of report.aggregate.arms) {
  console.log(" ", arm.id, "total", arm.totalOps, "per", arm.opsPerVerifiedOutcome, "node", arm.edgeNodeOps, "comm", arm.communicationOps, "verified", arm.verifiedOutcomes);
}
console.log("strategy", report.strategy_memory.summary);
console.log("prereg", report.preregistrationHash);
console.log("body", built.hash);
console.log("file", built.fileSha256);

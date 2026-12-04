/**
 * Seal the Virtual Silicon V0.9 pre-registration, then run every arm.
 * The hash is sealed and written before any arm runs.
 * Run: npm run virtual-silicon:v0.9-benchmark
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  V09_FIXTURE_PATH,
  V09_PREREG_PATH,
  buildVirtualSiliconV09Fixture,
  sealVirtualSiliconV09Preregistration,
} from "../src/lib/capability/engine/virtual-silicon/benchmark-v09";

const root = join(import.meta.dirname, "..");
const sealed = sealVirtualSiliconV09Preregistration();
mkdirSync(dirname(join(root, V09_PREREG_PATH)), { recursive: true });
writeFileSync(join(root, V09_PREREG_PATH), sealed.text);
console.log("preregistration sealed", sealed.hash);

const built = buildVirtualSiliconV09Fixture();
if (built.preregText !== sealed.text || built.preregHash !== sealed.hash) {
  throw new Error("preregistration changed after it was sealed");
}
writeFileSync(join(root, V09_FIXTURE_PATH), built.text);

type Arm = {
  id: string;
  totalOps: number;
  opsPerVerifiedOutcome: number | null;
  verifiedOutcomes: number;
  tasks: number;
  interLevelOps: number;
  interLevelMessages: number;
  levels: Array<{ level: number; totalOps: number; interLevelOps: number }>;
  reuse: { fraction: string; rate: number; liveRejections: number } | null;
  memoryProbesRejected: number;
  memoryProbesAdversarial: number;
  proxy: { estimatedCostPerVerifiedOutcome: number | null; label: string };
};
const report = JSON.parse(built.text) as {
  preregistrationHash: string;
  fixture_sha256: string;
  verdict: string;
  fresh_seeds: number[];
  primary: Record<string, boolean | string>;
  aggregate: Record<string, Arm>;
  secondary: {
    overhead_reduction: Record<string, unknown>;
    ablation: Array<{ id: string; totalOps: number; opsPerVerifiedOutcome: number | null; beats_flat: boolean; beats_v08: boolean }>;
    per_workload: Array<Record<string, unknown>>;
  };
  commercialization: Record<string, unknown>;
  workloads: Array<{ id: string; arms: Array<{ id: string; epochs: Array<{ epoch: number; opsPerVerifiedOutcome: number | null; action: string | null; childHits: number }>; decisions: Array<{ epoch: number; action: string; lookups: number; verifiedHits: number; nextAction: string; reason: string }> }> }>;
};

console.log("verdict", report.verdict);
console.log("primary", JSON.stringify(report.primary));
for (const id of ["flat", "hierarchical-v0.8", "hierarchical-v0.9", "reduction-only", "memory-only", "no-autonomy", "v0.8-parity"]) {
  const arm = report.aggregate[id]!;
  console.log(id, "totalOps", arm.totalOps, "per", arm.opsPerVerifiedOutcome, "verified", `${arm.verifiedOutcomes}/${arm.tasks}`, "interLevelOps", arm.interLevelOps, "messages", arm.interLevelMessages,
    "levels", arm.levels.map((level) => `${level.level}:${level.totalOps}/${level.interLevelOps}`).join(" "),
    "reuse", arm.reuse ? `${arm.reuse.fraction} rejections ${arm.reuse.liveRejections}` : "-", "memoryProbes", `${arm.memoryProbesRejected}/${arm.memoryProbesAdversarial}`, "proxy", arm.proxy.estimatedCostPerVerifiedOutcome);
}
console.log("overhead", JSON.stringify(report.secondary.overhead_reduction));
for (const item of report.secondary.ablation) console.log("ablation", JSON.stringify(item));
for (const item of report.secondary.per_workload) console.log("workload", JSON.stringify(item));
for (const workload of report.workloads) {
  const arm = workload.arms.find((item) => item.id === "hierarchical-v0.9")!;
  console.log("epochs", workload.id, arm.epochs.map((epoch) => `${epoch.epoch}:${epoch.opsPerVerifiedOutcome}:${epoch.action}:${epoch.childHits}`).join(" "));
  for (const decision of arm.decisions) console.log("  decision", JSON.stringify(decision));
}
console.log("proxy", JSON.stringify(report.commercialization));
console.log("seeds", report.fresh_seeds.join(", "));
console.log("prereg", report.preregistrationHash);
console.log("fixture", report.fixture_sha256);

/**
 * Seal the Virtual Silicon V1.0 pre-registration, then run every arm on the fresh seeds.
 * The hash is sealed and written before any arm runs.
 * Run: npm run virtual-silicon:v1.0-benchmark
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  V10_FIXTURE_PATH,
  V10_PREREG_PATH,
  buildVirtualSiliconV10Fixture,
  sealVirtualSiliconV10Preregistration,
  v09ParityAgainstFixture,
} from "../src/lib/capability/engine/virtual-silicon/benchmark-v10";

const root = join(import.meta.dirname, "..");
const sealed = sealVirtualSiliconV10Preregistration();
mkdirSync(dirname(join(root, V10_PREREG_PATH)), { recursive: true });
writeFileSync(join(root, V10_PREREG_PATH), sealed.text);
console.log("preregistration sealed", sealed.hash);

const parity = v09ParityAgainstFixture();
console.log("v0.9 parity", parity.matches, parity.detail);
const built = buildVirtualSiliconV10Fixture(parity);
if (built.preregText !== sealed.text || built.preregHash !== sealed.hash) throw new Error("preregistration changed after it was sealed");
writeFileSync(join(root, V10_FIXTURE_PATH), built.text);

type Test = { test: string; passed: boolean };
type ArmRow = {
  totalOps: number;
  opsPerVerifiedOutcome: number | null;
  verifiedOutcomes: number;
  tasks: number;
  memoryProbesRejected: number;
  memoryProbesAdversarial: number;
  reuse: unknown;
  proxy: { estimatedCostPerVerifiedOutcome: number | null };
};
type RunRow = { run: number; opsPerVerifiedOutcome: number | null; proxyCostPerVerifiedOutcome: number | null; childHits: number; compositeHits: number };
const report = JSON.parse(built.text) as {
  verdict: string;
  primary: unknown;
  aggregate: Record<string, ArmRow>;
  secondary: {
    v10_vs_v09: unknown;
    v10_vs_flat: unknown;
    v10_vs_flat_closed_form: unknown;
    ablation: unknown[];
    per_workload: Array<{
      id: string;
      arms: unknown;
      v10BeatsV09Ops: Test;
      v10BeatsV09Proxy: Test;
      v10BeatsFlatOps: Test;
      v10BeatsFlatProxy: Test;
      v10BeatsFairnessOps: Test;
      v10BeatsFairnessProxy: Test;
      runs: Array<{ arm: string; runs: RunRow[] }>;
      reuse: unknown;
    }>;
  };
  commercialization: unknown;
  fresh_seeds: number[];
  preregistrationHash: string;
  fixture_sha256: string;
};
console.log("verdict", report.verdict);
console.log("primary", JSON.stringify(report.primary));
for (const [id, arm] of Object.entries(report.aggregate)) {
  console.log(id, "totalOps", arm.totalOps, "opsPerVerified", arm.opsPerVerifiedOutcome, "proxyPerVerified", arm.proxy.estimatedCostPerVerifiedOutcome, "verified", `${arm.verifiedOutcomes}/${arm.tasks}`, "memoryProbes", `${arm.memoryProbesRejected}/${arm.memoryProbesAdversarial}`, "reuse", JSON.stringify(arm.reuse));
}
console.log("secondary", JSON.stringify({ v10_vs_v09: report.secondary.v10_vs_v09, v10_vs_flat: report.secondary.v10_vs_flat, v10_vs_flat_closed_form: report.secondary.v10_vs_flat_closed_form }));
for (const item of report.secondary.ablation) console.log("ablation", JSON.stringify(item));
for (const item of report.secondary.per_workload) {
  console.log("workload", item.id, JSON.stringify(item.arms));
  console.log("  tests", JSON.stringify({ v09ops: item.v10BeatsV09Ops.passed, v09proxy: item.v10BeatsV09Proxy.passed, flatops: item.v10BeatsFlatOps.passed, flatproxy: item.v10BeatsFlatProxy.passed, fairops: item.v10BeatsFairnessOps.passed, fairproxy: item.v10BeatsFairnessProxy.passed }));
  for (const run of item.runs) console.log("  runs", run.arm, run.runs.map((r) => `${r.run}:${r.opsPerVerifiedOutcome}/${r.proxyCostPerVerifiedOutcome}:${r.childHits}/${r.compositeHits}`).join(" "));
  console.log("  reuse", JSON.stringify(item.reuse));
}
console.log("proxy", JSON.stringify(report.commercialization));
console.log("seeds", report.fresh_seeds.join(", "));
console.log("prereg", report.preregistrationHash);
console.log("fixture", report.fixture_sha256);

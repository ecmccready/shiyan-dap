/**
 * Seal the Virtual Silicon V1.4 preregistration, then run calibration, the offline frozen expected-cost policy, and
 * the held-out families on fresh seeds. The preregistration hash is sealed and written before any calibration or
 * held-out run. Earlier milestones' files are read, never written.
 * Run: npm run virtual-silicon:v1.4-benchmark
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { V14_FIXTURE_PATH, V14_PREREG_PATH, buildV14Fixture, sealV14 } from "../src/lib/capability/engine/virtual-silicon/benchmark-v14";

const root = join(import.meta.dirname, "..");
const sealed = sealV14();
writeFileSync(join(root, V14_PREREG_PATH), sealed.text);
console.log("V1.4 preregistration sealed", sealed.hash);
const built = buildV14Fixture();
if (built.preregText !== sealed.text || built.preregHash !== sealed.hash) throw new Error("V1.4 preregistration changed after it was sealed");
writeFileSync(join(root, V14_FIXTURE_PATH), built.text);

type Test = { test: string; passed: boolean };
type Fam = {
  id: string; suitability: string; chosen: string; predictedChoice: string; estimatedChosen: number; actualChosen: number; optimizedL0: number; l1Reuse: number; l2Reuse: number; bestFixed: string; bestFixedNumerator: number;
  estimates: { action: string; predicted: number; estimate: number; actual: number }[]; arms: { id: string; numerator: number; bitExact: boolean }[];
  separation: Record<string, unknown>; vsOptimizedL0: { execution: Test; amortized: Test }; l2VsL1: Test; a: unknown; b: unknown; c: { execution: Test; amortized: Test };
};
const f = JSON.parse(built.text) as { verdict: string; preregistrationHash: string; fixture_sha256: string; calibrationLedgerLine: string; families: Fam[]; calibration: { instance: string; entries: { action: string; buckets: number[]; numerator: number }[] }[]; conditionA: unknown; conditionB: unknown; conditionC: unknown; aggregate: unknown; gates: unknown; maxEstimateError: number; summary: { statement: string } };
for (const c of f.calibration) console.log("calibration", c.instance, c.entries.map((e) => `${e.action}:${e.numerator}:[${e.buckets.join(",")}]`).join(" "));
console.log(f.calibrationLedgerLine);
for (const w of f.families) {
  console.log("family", w.id, w.suitability, "chosen", w.chosen, "(predicted", w.predictedChoice + ")", "est", w.estimatedChosen, "actual", w.actualChosen, "L0", w.optimizedL0, "L1", w.l1Reuse, "L2", w.l2Reuse, "best", w.bestFixed, w.bestFixedNumerator);
  console.log("   estimates", w.estimates.map((e) => `${e.action}:${e.predicted}/${e.estimate}/${e.actual}`).join(" "));
  console.log("   arms", w.arms.map((a) => `${a.id}:${a.numerator}:${a.bitExact}`).join(" "));
  console.log("   separation", JSON.stringify(w.separation), "a", JSON.stringify(w.a), "b", JSON.stringify(w.b));
  console.log("   vsL0 exec", w.vsOptimizedL0.execution.test, w.vsOptimizedL0.execution.passed, "amort", w.vsOptimizedL0.amortized.test, w.vsOptimizedL0.amortized.passed, "L2vsL1", w.l2VsL1.test, w.l2VsL1.passed, "c exec", w.c.execution.passed, "c amort", w.c.amortized.passed);
}
console.log("A", JSON.stringify(f.conditionA), "B", JSON.stringify(f.conditionB), "C", JSON.stringify(f.conditionC), "maxEstimateError", f.maxEstimateError);
console.log("aggregate", JSON.stringify(f.aggregate));
console.log("gates", JSON.stringify(f.gates));
console.log(f.summary.statement);
console.log("verdict", f.verdict, "prereg", f.preregistrationHash, "fixture", f.fixture_sha256);

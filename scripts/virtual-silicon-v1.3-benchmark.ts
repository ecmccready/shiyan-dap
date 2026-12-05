/**
 * Seal the Virtual Silicon V1.3 preregistration, then run calibration, the offline frozen policy, and the held-out
 * families on fresh seeds. The preregistration hash is sealed and written before any calibration or held-out run.
 * Run: npm run virtual-silicon:v1.3-benchmark
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { V13_FIXTURE_PATH, V13_PREREG_PATH, buildV13Fixture, sealV13 } from "../src/lib/capability/engine/virtual-silicon/benchmark-v13";

const root = join(import.meta.dirname, "..");
const sealed = sealV13();
writeFileSync(join(root, V13_PREREG_PATH), sealed.text);
console.log("V1.3 preregistration sealed", sealed.hash);
const built = buildV13Fixture();
if (built.preregText !== sealed.text || built.preregHash !== sealed.hash) throw new Error("V1.3 preregistration changed after it was sealed");
writeFileSync(join(root, V13_FIXTURE_PATH), built.text);

type Fam = {
  id: string; suitability: string; chosen: string; chosenLevel: string; estimatedChosen: number; actualChosen: number; optimizedL0: number; bestFixed: string; bestFixedNumerator: number;
  estimates: { action: string; estimate: number | null; actual: number }[]; arms: { id: string; numerator: number; bitExact: boolean }[];
  a: { execution: { test: string; passed: boolean }; amortized: { test: string; passed: boolean }; witness: boolean }; b: { execution: { test: string; passed: boolean }; amortized: { test: string; passed: boolean } };
  reductions: { memory: { r1: number; r2: number; total: number; accounted: boolean }; noMemory: { r1: number; r2: number; total: number; accounted: boolean } };
  signature: Record<string, number | string>;
};
const f = JSON.parse(built.text) as { verdict: string; preregistrationHash: string; fixture_sha256: string; calibrationLedgerLine: string; families: Fam[]; calibration: { instance: string; entries: { action: string; buckets: number[]; numerator: number; bitExact: boolean }[] }[]; hardRequirementA: unknown; conditionB: unknown; aggregate: unknown; gates: unknown; summary: { statement: string }; fresh_seeds: number[] };
for (const c of f.calibration) console.log("calibration", c.instance, c.entries.map((e) => `${e.action}:${e.numerator}:[${e.buckets.join(",")}]:${e.bitExact}`).join(" "));
console.log(f.calibrationLedgerLine);
for (const w of f.families) {
  console.log("family", w.id, w.suitability, "chosen", w.chosen, w.chosenLevel, "est", w.estimatedChosen, "actual", w.actualChosen, "L0", w.optimizedL0, "best", w.bestFixed, w.bestFixedNumerator, "witness", w.a.witness);
  console.log("   sig", JSON.stringify(w.signature));
  console.log("   estimates", w.estimates.map((e) => `${e.action}:${e.estimate}/${e.actual}`).join(" "));
  console.log("   arms", w.arms.map((a) => `${a.id}:${a.numerator}:${a.bitExact}`).join(" "));
  console.log("   a exec", w.a.execution.test, w.a.execution.passed, "a amort", w.a.amortized.test, w.a.amortized.passed, "b exec", w.b.execution.test, w.b.execution.passed, "b amort", w.b.amortized.passed);
  console.log("   reductions", JSON.stringify(w.reductions));
}
console.log("A", JSON.stringify(f.hardRequirementA), "B", JSON.stringify(f.conditionB));
console.log("aggregate", JSON.stringify(f.aggregate));
console.log("gates", JSON.stringify(f.gates));
console.log(f.summary.statement);
console.log("verdict", f.verdict, "prereg", f.preregistrationHash, "fixture", f.fixture_sha256, "seeds", f.fresh_seeds.length, f.fresh_seeds[0], f.fresh_seeds.at(-1));

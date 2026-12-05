/**
 * Seal the Virtual Silicon V1.3 amendment A preregistration, then run calibration, the offline frozen policy with the
 * measured L1-vs-L2 separation, and the held-out families on fresh seeds. The preregistration hash is sealed and
 * written before any amended calibration or held-out run. The original V1.3 files are read, never written.
 * Run: npm run virtual-silicon:v1.3a-benchmark
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { V13A_FIXTURE_PATH, V13A_PREREG_PATH, buildAmendmentV13AFixture, sealAmendmentV13A } from "../src/lib/capability/engine/virtual-silicon/amendment-v13a";

const root = join(import.meta.dirname, "..");
const sealed = sealAmendmentV13A();
writeFileSync(join(root, V13A_PREREG_PATH), sealed.text);
console.log("V1.3 amendment A preregistration sealed", sealed.hash);
const built = buildAmendmentV13AFixture();
if (built.preregText !== sealed.text || built.preregHash !== sealed.hash) throw new Error("V1.3a preregistration changed after it was sealed");
writeFileSync(join(root, V13A_FIXTURE_PATH), built.text);

type Fam = {
  id: string; chosen: string; chosenLevel: string; estimatedChosen: number; actualChosen: number; optimizedL0: number; bestFixed: string; bestFixedNumerator: number;
  estimates: { action: string; estimate: number | null; originalEstimate: number | null; actual: number }[]; arms: { id: string; numerator: number; bitExact: boolean }[];
  separation: Record<string, unknown>;
  a: { execution: { test: string; passed: boolean }; amortized: { test: string; passed: boolean }; witness: boolean }; b: { execution: { test: string; passed: boolean }; amortized: { test: string; passed: boolean } };
};
const f = JSON.parse(built.text) as { verdict: string; preregistrationHash: string; fixture_sha256: string; calibrationLedgerLine: string; families: Fam[]; calibration: { instance: string; entries: { action: string; buckets: number[]; numerator: number }[] }[]; requirementA: unknown; conditionB: unknown; aggregate: unknown; gates: unknown; summary: { statement: string } };
for (const c of f.calibration) console.log("calibration", c.instance, c.entries.map((e) => `${e.action}:${e.numerator}:[${e.buckets.join(",")}]`).join(" "));
console.log(f.calibrationLedgerLine);
for (const w of f.families) {
  console.log("family", w.id, "chosen", w.chosen, "est", w.estimatedChosen, "actual", w.actualChosen, "L0", w.optimizedL0, "best", w.bestFixed, w.bestFixedNumerator, "witness", w.a.witness);
  console.log("   estimates", w.estimates.map((e) => `${e.action}:${e.estimate}(v13 ${e.originalEstimate})/${e.actual}`).join(" "));
  console.log("   arms", w.arms.map((a) => `${a.id}:${a.numerator}:${a.bitExact}`).join(" "));
  console.log("   separation", JSON.stringify(w.separation));
  console.log("   a exec", w.a.execution.test, w.a.execution.passed, "a amort", w.a.amortized.test, w.a.amortized.passed, "b exec", w.b.execution.test, w.b.execution.passed, "b amort", w.b.amortized.test, w.b.amortized.passed);
}
console.log("A", JSON.stringify(f.requirementA), "B", JSON.stringify(f.conditionB));
console.log("aggregate", JSON.stringify(f.aggregate));
console.log("gates", JSON.stringify(f.gates));
console.log(f.summary.statement);
console.log("verdict", f.verdict, "prereg", f.preregistrationHash, "fixture", f.fixture_sha256);

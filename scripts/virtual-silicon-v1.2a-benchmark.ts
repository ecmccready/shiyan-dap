/**
 * Seal the Virtual Silicon V1.2 amendment A preregistration, then run the offline frozen choice on its fresh seeds.
 * The amendment hash is sealed and written before any amended run. The original V1.2 files are not touched.
 * Run: npm run virtual-silicon:v1.2a-benchmark
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { V12A_FIXTURE_PATH, V12A_PREREG_PATH, buildAmendmentV12AFixture, sealAmendmentV12A } from "../src/lib/capability/engine/virtual-silicon/amendment-v12a";

const root = join(import.meta.dirname, "..");
const sealed = sealAmendmentV12A();
writeFileSync(join(root, V12A_PREREG_PATH), sealed.text);
console.log("V1.2 amendment A preregistration sealed", sealed.hash);
const built = buildAmendmentV12AFixture();
if (built.preregText !== sealed.text || built.preregHash !== sealed.hash) throw new Error("amendment preregistration changed after it was sealed");
writeFileSync(join(root, V12A_FIXTURE_PATH), built.text);

const f = JSON.parse(built.text) as {
  verdict: string; preregistrationHash: string; fixture_sha256: string; fresh_seeds: number[]; frozen: Record<string, string>;
  learning: { instance: string; actions: { action: string; epochNumerators: number[]; arm: { numerator: number; bitExact: boolean } }[] }[];
  workloads: { id: string; chosen: string; estimatedChosen: number; adaptive: { numerator: number }; fixed: { id: string; numerator: number; bitExact: boolean }[]; best: string; passed: boolean; test: string }[];
  amortized: unknown; totals: unknown; breakEven: unknown; gates: unknown; experienceProbes: { rejected: number; adversarial: number; controlAccepted: boolean }; v10_parity: { matches: boolean }; repeatability: { match: boolean }; summary: { statement: string };
};
for (const l of f.learning) console.log("learning", l.instance, l.actions.map((a) => `${a.action}:${a.arm.numerator}:[${a.epochNumerators.join(",")}]:${a.arm.bitExact}`).join(" "));
console.log("frozen", JSON.stringify(f.frozen));
for (const w of f.workloads) console.log("workload", w.id, w.chosen, "est", w.estimatedChosen, "adaptive", w.adaptive.numerator, "best", w.best, w.passed, w.test, "|", w.fixed.map((a) => `${a.id}:${a.numerator}:${a.bitExact}`).join(" "));
console.log("amortized", JSON.stringify(f.amortized));
console.log("totals", JSON.stringify(f.totals));
console.log("breakEven", JSON.stringify(f.breakEven));
console.log("gates", JSON.stringify(f.gates), "probes", f.experienceProbes.rejected, f.experienceProbes.adversarial, f.experienceProbes.controlAccepted, "parity", f.v10_parity.matches, "repeat", f.repeatability.match);
console.log(f.summary.statement);
console.log("verdict", f.verdict, "seeds", f.fresh_seeds.length, f.fresh_seeds[0], f.fresh_seeds.at(-1));
console.log("prereg", f.preregistrationHash, "fixture", f.fixture_sha256);

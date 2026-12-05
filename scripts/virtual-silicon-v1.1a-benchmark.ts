/**
 * Seal the Virtual Silicon V1.1 amendment A preregistration, then run the offline policy on its fresh seeds.
 * The amendment hash is sealed and written before any amended run. The original V1.1 files are not touched.
 * Run: npm run virtual-silicon:v1.1a-benchmark
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { V11A_FIXTURE_PATH, V11A_PREREG_PATH, buildAmendmentAFixture, sealAmendmentA } from "../src/lib/capability/engine/virtual-silicon/amendment-v11a";

const root = join(import.meta.dirname, "..");
const sealed = sealAmendmentA();
writeFileSync(join(root, V11A_PREREG_PATH), sealed.text);
console.log("amendment preregistration sealed", sealed.hash);
const built = buildAmendmentAFixture();
if (built.preregText !== sealed.text || built.preregHash !== sealed.hash) throw new Error("amendment preregistration changed after it was sealed");
writeFileSync(join(root, V11A_FIXTURE_PATH), built.text);

const f = JSON.parse(built.text) as {
  verdict: string; frozen: Record<string, string>; v10_parity: { matches: boolean }; repeatability: { match: boolean };
  calibration: { family: string; choice: string; cost: { numerator: number }; arms: { id: string; numerator: number; bitExact: boolean }[] }[];
  workloads: { id: string; chosen: string; verdict: string; test: string; best: string; choiceIsBest: boolean; autonomous: { numerator: number; proxyCostPerVerifiedOutcome: number }; fixed: { id: string; numerator: number; proxyCostPerVerifiedOutcome: number; bitExact: boolean; verifiedOutcomes: number; tasks: number; memoryProbesRejected: number; memoryProbesAdversarial: number }[] }[];
  oneTime: Record<string, { totalOps: number; memoryOps: number; numerator: number }>;
  experience: unknown; totals: unknown; breakEven: unknown; fresh_seeds: number[]; fixture_sha256: string; preregistrationHash: string;
};
for (const c of f.calibration) console.log("calibration", c.family, "choice", c.choice, "cost", c.cost.numerator, c.arms.map((a) => `${a.id}:${a.numerator}:${a.bitExact}`).join(" "));
console.log("frozen", JSON.stringify(f.frozen));
for (const w of f.workloads) {
  console.log("workload", w.id, w.verdict, "chosen", w.chosen, "auto", w.autonomous.numerator, w.autonomous.proxyCostPerVerifiedOutcome, "best", w.best, w.choiceIsBest, w.test);
  for (const a of w.fixed) console.log("   ", a.id, a.numerator, a.proxyCostPerVerifiedOutcome, `${a.verifiedOutcomes}/${a.tasks}`, a.bitExact, `${a.memoryProbesRejected}/${a.memoryProbesAdversarial}`);
}
console.log("oneTime", JSON.stringify(f.oneTime));
console.log("experience", JSON.stringify(f.experience));
console.log("totals", JSON.stringify(f.totals));
console.log("breakEven", JSON.stringify(f.breakEven));
console.log("parity", f.v10_parity.matches, "repeat", f.repeatability.match);
console.log("verdict", f.verdict);
console.log("seeds", f.fresh_seeds.length, f.fresh_seeds[0], f.fresh_seeds.at(-1));
console.log("prereg", f.preregistrationHash);
console.log("fixture", f.fixture_sha256);

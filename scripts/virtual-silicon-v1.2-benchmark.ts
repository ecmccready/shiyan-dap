/**
 * Seal the Virtual Silicon V1.2 preregistration, then run learning and the held-out workloads on fresh seeds.
 * The preregistration hash is sealed and written before any learning or held-out run.
 * Run: npm run virtual-silicon:v1.2-benchmark
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { V12_FIXTURE_PATH, V12_PREREG_PATH, buildV12Fixture, sealV12 } from "../src/lib/capability/engine/virtual-silicon/benchmark-v12";

const root = join(import.meta.dirname, "..");
const sealed = sealV12();
writeFileSync(join(root, V12_PREREG_PATH), sealed.text);
console.log("V1.2 preregistration sealed", sealed.hash);
const built = buildV12Fixture();
if (built.preregText !== sealed.text || built.preregHash !== sealed.hash) throw new Error("V1.2 preregistration changed after it was sealed");
writeFileSync(join(root, V12_FIXTURE_PATH), built.text);

const f = JSON.parse(built.text) as {
  verdict: string; preregistrationHash: string; fixture_sha256: string; fresh_seeds: number[]; learningCostLine: string;
  learning: { instance: string; actions: { action: string; epochNumerators: number[]; arm: { numerator: number; bitExact: boolean } }[] }[];
  workloads: { id: string; chosen: string; chosenLevel: string; why: string; estimatedChosen: number; actualChosen: number; adaptive: { numerator: number }; policy: { numerator: number }; fixed: { id: string; numerator: number; bitExact: boolean }[]; actual: { action: string; numerator: number }[]; estimates: { action: string; estimate: number | null }[]; bestFixed: string; bestFixedNumerator: number; adaptiveBeatBestFixed: boolean; cheapestActualAction: string }[];
  aggregate: unknown; gates: Record<string, boolean>; experienceProbes: { rejected: number; adversarial: number; controlAccepted: boolean }; v10_parity: { matches: boolean }; repeatability: { match: boolean }; summary: { statement: string };
};
for (const l of f.learning) console.log("learning", l.instance, l.actions.map((a) => `${a.action}:${a.arm.numerator}:[${a.epochNumerators.join(",")}]:${a.arm.bitExact}`).join(" "));
console.log(f.learningCostLine);
for (const w of f.workloads) {
  console.log("workload", w.id, "chosen", w.chosen, w.chosenLevel, "est", w.estimatedChosen, "actual", w.actualChosen, "policy", w.policy.numerator, "adaptive", w.adaptive.numerator, "best", w.bestFixed, w.bestFixedNumerator, "beat", w.adaptiveBeatBestFixed, "cheapest action", w.cheapestActualAction);
  console.log("   estimates", w.estimates.map((e) => `${e.action}:${e.estimate}`).join(" "));
  console.log("   actual   ", w.actual.map((e) => `${e.action}:${e.numerator}`).join(" "));
  console.log("   fixed    ", w.fixed.map((e) => `${e.id}:${e.numerator}:${e.bitExact}`).join(" "));
}
console.log("aggregate", JSON.stringify(f.aggregate));
console.log("gates", JSON.stringify(f.gates), "probes", JSON.stringify(f.experienceProbes), "parity", f.v10_parity.matches, "repeat", f.repeatability.match);
console.log(f.summary.statement);
console.log("verdict", f.verdict);
console.log("seeds", f.fresh_seeds.length, f.fresh_seeds[0], f.fresh_seeds.at(-1));
console.log("prereg", f.preregistrationHash);
console.log("fixture", f.fixture_sha256);

/**
 * Seal the Virtual Silicon V1.1 pre-registration, then run the autonomous closed loop on the fresh seeds.
 * The hash is sealed and written before any arm runs.
 * Run: npm run virtual-silicon:v1.1-benchmark
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  V11_FIXTURE_PATH,
  V11_PREREG_PATH,
  buildVirtualSiliconV11Fixture,
  sealVirtualSiliconV11Preregistration,
  v10ParityAgainstFixture,
} from "../src/lib/capability/engine/virtual-silicon/benchmark-v11";

const root = join(import.meta.dirname, "..");
const sealed = sealVirtualSiliconV11Preregistration();
mkdirSync(dirname(join(root, V11_PREREG_PATH)), { recursive: true });
writeFileSync(join(root, V11_PREREG_PATH), sealed.text);
console.log("preregistration sealed", sealed.hash);

const parity = v10ParityAgainstFixture();
console.log("v1.0 parity", parity.matches, parity.detail);
const built = buildVirtualSiliconV11Fixture(parity);
if (built.preregText !== sealed.text || built.preregHash !== sealed.hash) throw new Error("preregistration changed after it was sealed");
writeFileSync(join(root, V11_FIXTURE_PATH), built.text);

type ArmRow = { id: string; totalOps: number; memoryOps: number; numerator: number; verifiedOutcomes: number; tasks: number; bitExact: boolean; proxyCostPerVerifiedOutcome: number | null };
type Cost = { totalOps: number; memoryOps: number; numerator: number };
type Workload = {
  id: string;
  consult: { result: string; ops: number; source: string | null; changedDecision: boolean; calibrationWouldHaveChosen: string; calibrationAvoided: Cost | null };
  calibration: { booked: boolean; arms: ArmRow[]; eligible: string[]; cost: Cost };
  choice: { arm: string; basis: string; decisionOps: number };
  heldOut: { arms: ArmRow[]; best: string; choiceIsBest: boolean };
  autonomous: { policy: Record<string, number>; viewA: Cost & { proxyCostPerVerifiedOutcome: number | null }; viewB: Cost & { proxyCostPerVerifiedOutcome: number | null } };
  viewA: { test: string; passed: boolean; excessNumerator: number; excessOps: number };
  viewB: { autonomousNumerator: number; paysForExploration: boolean; perArm: { id: string; numerator: number; breakEvenHeldOutInstances: number | null }[] };
  gates: Record<string, boolean>;
  verdict: string;
};
const report = JSON.parse(built.text) as {
  verdict: string;
  workloads: Workload[];
  experience_probes: { cases: { id: string; result: string; reasons: string[]; passed: boolean; ops: number }[]; ops: number; rejected: number; adversarial: number };
  experience_store: unknown;
  repeatability: unknown;
  summary: unknown;
  fresh_seeds: number[];
  preregistrationHash: string;
  fixture_sha256: string;
};
for (const item of report.workloads) {
  console.log("workload", item.id, "verdict", item.verdict, "choice", item.choice.arm, item.choice.basis, "decisionOps", item.choice.decisionOps);
  console.log("  consult", JSON.stringify(item.consult));
  console.log("  calibration booked", item.calibration.booked, JSON.stringify(item.calibration.cost), "eligible", item.calibration.eligible.join(","));
  for (const arm of item.calibration.arms) console.log("    cal", arm.id, arm.totalOps, arm.memoryOps, arm.numerator, `${arm.verifiedOutcomes}/${arm.tasks}`, arm.bitExact);
  for (const arm of item.heldOut.arms) console.log("    held", arm.id, arm.totalOps, arm.memoryOps, arm.numerator, `${arm.verifiedOutcomes}/${arm.tasks}`, arm.bitExact, arm.proxyCostPerVerifiedOutcome);
  console.log("  policy", JSON.stringify(item.autonomous.policy));
  console.log("  viewA", JSON.stringify(item.autonomous.viewA), JSON.stringify(item.viewA));
  console.log("  viewB", JSON.stringify(item.autonomous.viewB), JSON.stringify(item.viewB));
  console.log("  gates", JSON.stringify(item.gates), "best", item.heldOut.best, "choiceIsBest", item.heldOut.choiceIsBest);
}
console.log("experience probes", `${report.experience_probes.rejected}/${report.experience_probes.adversarial}`, "ops", report.experience_probes.ops);
for (const item of report.experience_probes.cases) console.log("  probe", item.id, item.result, item.reasons.join(","), item.passed, item.ops);
console.log("store", JSON.stringify(report.experience_store));
console.log("repeatability", JSON.stringify(report.repeatability));
console.log("summary", JSON.stringify(report.summary));
console.log("verdict", report.verdict);
console.log("seeds", report.fresh_seeds.length, report.fresh_seeds[0], report.fresh_seeds.at(-1));
console.log("prereg", report.preregistrationHash);
console.log("fixture", report.fixture_sha256);

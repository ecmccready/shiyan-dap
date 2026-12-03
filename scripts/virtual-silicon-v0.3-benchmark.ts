/**
 * Seal the Virtual Silicon V0.3 pre-registration, then run every miss-rate bin.
 * The hash is sealed before any arm runs.
 * Run: npm run virtual-silicon:v0.3-benchmark
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  V03_FIXTURE_PATH,
  V03_PREREG_PATH,
  V03_RTL_PATH,
  buildVirtualSiliconV03Fixture,
  previewVirtualSiliconV03,
  sealVirtualSiliconV03Preregistration,
} from "../src/lib/capability/engine/virtual-silicon/benchmark-v03";
import { hardwareCompanionText, measureVirtualSiliconV03Rtl } from "./virtual-silicon-v0.3-rtl";

const root = join(import.meta.dirname, "..");
const sealed = sealVirtualSiliconV03Preregistration();
mkdirSync(dirname(join(root, V03_PREREG_PATH)), { recursive: true });
writeFileSync(join(root, V03_PREREG_PATH), sealed.text);
console.log("preregistration sealed", sealed.hash);

const preview = previewVirtualSiliconV03();
if (preview.preregHash !== sealed.hash) throw new Error("preregistration changed after it was sealed");
console.log("software verdict", preview.verdict);

const companion = measureVirtualSiliconV03Rtl(root, sealed.hash, preview.verdict);
const companionText = hardwareCompanionText(companion);
writeFileSync(join(root, V03_RTL_PATH), companionText);
const built = buildVirtualSiliconV03Fixture(companionText);
if (built.preregText !== sealed.text || built.preregHash !== sealed.hash) {
  throw new Error("preregistration changed after it was sealed");
}
writeFileSync(join(root, V03_FIXTURE_PATH), built.text);
const report = JSON.parse(built.text) as {
  verdict: string;
  failing_bins: string[];
  preregistrationHash: string;
  bins: Array<{
    id: string;
    miss_rate_fraction: string;
    leverageGvsB: number;
    verdict: string;
    computationsAvoided_B: number;
    computationsAvoided_G: number;
    arms: Array<{ id: string; totalOps: number; computationsAvoided: number; estimatedCostPerVerifiedOutcome: number; correctness: { verifiedOutcomes: number; totalTasks: number } }>;
  }>;
  hardware_translation_gate: {
    gate_status: string;
    reason: string | null;
    place_and_route: { lut_trellis_comb: number; ff_trellis_ff: number; bram_dp16kd: number; fmax_mhz: number } | null;
    rtl_simulation: { mismatches: number; vectors: number } | null;
  };
};
console.log("verdict", report.verdict, "failing", report.failing_bins.join(",") || "none");
for (const bin of report.bins) {
  const baseline = bin.arms.find((arm) => arm.id === "baseline");
  const armB = bin.arms.find((arm) => arm.id === "B");
  const armG = bin.arms.find((arm) => arm.id === "G");
  console.log(
    bin.id,
    bin.miss_rate_fraction,
    "leverage", bin.leverageGvsB,
    bin.verdict,
    "B", armB?.totalOps, armB?.computationsAvoided, armB?.estimatedCostPerVerifiedOutcome,
    "G", armG?.totalOps, armG?.computationsAvoided, armG?.estimatedCostPerVerifiedOutcome,
    "base", baseline?.totalOps,
  );
}
console.log("hardware", report.hardware_translation_gate.gate_status, report.hardware_translation_gate.reason ?? "");
console.log("pnr", JSON.stringify(report.hardware_translation_gate.place_and_route));
console.log("sim", JSON.stringify(report.hardware_translation_gate.rtl_simulation));
console.log("prereg", report.preregistrationHash);
console.log("body", built.hash);
console.log("file", built.fileSha256);

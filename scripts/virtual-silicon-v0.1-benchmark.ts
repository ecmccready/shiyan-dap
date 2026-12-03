/**
 * Seal the Virtual Silicon V0.1 pre-registration, then run Baseline, Arm B, Arm D, and Arm F.
 * The hash is sealed before any arm runs.
 * Run: npm run virtual-silicon:v0.1-benchmark
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  V01_FIXTURE_PATH,
  V01_PREREG_PATH,
  buildVirtualSiliconV01Fixture,
  sealVirtualSiliconV01Preregistration,
} from "../src/lib/capability/engine/virtual-silicon/benchmark-v01";

const root = join(import.meta.dirname, "..");
const sealed = sealVirtualSiliconV01Preregistration();
mkdirSync(dirname(join(root, V01_PREREG_PATH)), { recursive: true });
writeFileSync(join(root, V01_PREREG_PATH), sealed.text);
console.log("preregistration sealed", sealed.hash);

const built = buildVirtualSiliconV01Fixture();
if (built.preregText !== sealed.text || built.preregHash !== sealed.hash) {
  throw new Error("preregistration changed after it was sealed");
}
writeFileSync(join(root, V01_FIXTURE_PATH), built.text);
const report = JSON.parse(built.text) as {
  status: string;
  verdict: string;
  preregistrationHash: string;
  preregistration_file_sha256: string;
  fixture_sha256: string;
  fresh_seeds: number[];
  leverageFvsB: number;
  leverageFvsD: number;
  verified_B: number;
  totalOps_B: number;
  verified_D: number;
  totalOps_D: number;
  verified_F: number;
  totalOps_F: number;
  interpretation: string;
  arms: Array<{
    id: string;
    label: string;
    totalOps: number;
    computeOps: number;
    communicationOps: number;
    edgeMessages: number;
    memoryStoreOps: number;
    memoryRetrieveOps: number;
    memoryVerifyOps: number;
    barrierLoopOps: number;
    scpStubOps: number;
    scpStubOpsOnReusedTasks: number;
    scpStubOpsOnNewlyComputedTasks: number;
    computationsAvoided: number;
    opsPerVerifiedOutcome: number;
    reused: number;
    newlyComputed: number;
    correctness: { verifiedOutcomes: number; totalTasks: number; probesRejected: number; bitExactMatchRate: number };
  }>;
};
console.log(report.status);
console.log("verdict", report.verdict);
console.log("seeds", report.fresh_seeds.join(","));
console.log("leverageFvsB", report.leverageFvsB);
console.log("leverageFvsD", report.leverageFvsD);
console.log("B", report.verified_B, report.totalOps_B, "D", report.verified_D, report.totalOps_D, "F", report.verified_F, report.totalOps_F);
for (const arm of report.arms) {
  console.log(
    arm.id,
    "total", arm.totalOps,
    "compute", arm.computeOps,
    "comm", arm.communicationOps,
    "edges", arm.edgeMessages,
    "store", arm.memoryStoreOps,
    "retrieve", arm.memoryRetrieveOps,
    "verify", arm.memoryVerifyOps,
    "barrier", arm.barrierLoopOps,
    "stub", arm.scpStubOps,
    "stubHits", arm.scpStubOpsOnReusedTasks,
    "stubMiss", arm.scpStubOpsOnNewlyComputedTasks,
    "avoided", arm.computationsAvoided,
    "verified", `${arm.correctness.verifiedOutcomes}/${arm.correctness.totalTasks}`,
    "probes", arm.correctness.probesRejected,
    "bitExact", arm.correctness.bitExactMatchRate,
    "per", arm.opsPerVerifiedOutcome,
    "reused", arm.reused,
    "new", arm.newlyComputed,
  );
}
console.log(report.interpretation);
console.log("prereg", report.preregistrationHash);
console.log("preregFile", report.preregistration_file_sha256);
console.log("body", report.fixture_sha256);
console.log("file", built.fileSha256);

/**
 * Seal the Virtual Silicon V0.2 pre-registration, then run Baseline, Arm B, and Arm G.
 * The hash is sealed before any arm runs.
 * Run: npm run virtual-silicon:v0.2-benchmark
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  V02_FIXTURE_PATH,
  V02_PREREG_PATH,
  buildVirtualSiliconV02Fixture,
  sealVirtualSiliconV02Preregistration,
} from "../src/lib/capability/engine/virtual-silicon/benchmark-v02";

const root = join(import.meta.dirname, "..");
const sealed = sealVirtualSiliconV02Preregistration();
mkdirSync(dirname(join(root, V02_PREREG_PATH)), { recursive: true });
writeFileSync(join(root, V02_PREREG_PATH), sealed.text);
console.log("preregistration sealed", sealed.hash);

const built = buildVirtualSiliconV02Fixture();
if (built.preregText !== sealed.text || built.preregHash !== sealed.hash) {
  throw new Error("preregistration changed after it was sealed");
}
writeFileSync(join(root, V02_FIXTURE_PATH), built.text);
const report = JSON.parse(built.text) as {
  status: string;
  verdict: string;
  preregistrationHash: string;
  preregistration_file_sha256: string;
  fixture_sha256: string;
  fresh_seeds: number[];
  leverageGvsB: number;
  verified_B: number;
  totalOps_B: number;
  computationsAvoided_B: number;
  verified_G: number;
  totalOps_G: number;
  computationsAvoided_G: number;
  computationsAvoided_delta_G_minus_B: number;
  interpretation: string;
  arms: Array<{
    id: string;
    label: string;
    totalOps: number;
    computeOps: number;
    vertexOps: number;
    faceOps: number;
    outcomeOps: number;
    communicationOps: number;
    edgeMessages: number;
    memoryStoreOps: number;
    memoryRetrieveOps: number;
    memoryVerifyOps: number;
    barrierLoopOps: number;
    scpStubOps: number;
    scpStubOpsOnReusedTasks: number;
    recoveryOps: number;
    recoveryOpsOnReusedTasks: number;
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
console.log("leverageGvsB", report.leverageGvsB);
console.log(
  "B", report.verified_B, report.totalOps_B, "avoided", report.computationsAvoided_B,
  "G", report.verified_G, report.totalOps_G, "avoided", report.computationsAvoided_G,
  "delta", report.computationsAvoided_delta_G_minus_B,
);
for (const arm of report.arms) {
  console.log(
    arm.id,
    "total", arm.totalOps,
    "compute", arm.computeOps,
    "vertex", arm.vertexOps,
    "face", arm.faceOps,
    "outcome", arm.outcomeOps,
    "comm", arm.communicationOps,
    "edges", arm.edgeMessages,
    "store", arm.memoryStoreOps,
    "retrieve", arm.memoryRetrieveOps,
    "verify", arm.memoryVerifyOps,
    "barrier", arm.barrierLoopOps,
    "stub", arm.scpStubOps,
    "stubHits", arm.scpStubOpsOnReusedTasks,
    "recovery", arm.recoveryOps,
    "recoveryHits", arm.recoveryOpsOnReusedTasks,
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

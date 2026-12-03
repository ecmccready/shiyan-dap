/**
 * Seal the Virtual Silicon V0 pre-registration, run the four configurations, and write the fixtures.
 * The hash is sealed inside the builder before any configuration runs.
 * Run: npm run virtual-silicon:v0-benchmark
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { V0_FIXTURE_PATH, V0_PREREG_PATH, buildVirtualSiliconV0Fixture } from "../src/lib/capability/engine/virtual-silicon/benchmark";

const root = join(import.meta.dirname, "..");
const built = buildVirtualSiliconV0Fixture();
mkdirSync(dirname(join(root, V0_FIXTURE_PATH)), { recursive: true });
writeFileSync(join(root, V0_PREREG_PATH), built.preregText);
writeFileSync(join(root, V0_FIXTURE_PATH), built.text);
const report = JSON.parse(built.text) as {
  status: string;
  preregistrationHash: string;
  preregistration_file_sha256: string;
  fixture_sha256: string;
  fresh_seeds: number[];
  configurations: Array<{
    id: string;
    label: string;
    totalOps: number;
    computeOps: number;
    communicationOps: number;
    edgeMessages: number;
    memoryOps: number;
    barrierLoopOps: number;
    scpStubOps: number;
    computationsAvoided: number;
    opsPerVerifiedOutcome: number;
    leverageVsBaseline: number;
    correctness: { verifiedOutcomes: number; totalTasks: number; probesRejected: number; bitExactMatchRate: number };
    communicationOverhead: { percentOfTotal: number };
  }>;
};
console.log(report.status);
console.log("seeds", report.fresh_seeds.join(","));
for (const config of report.configurations) {
  console.log(
    config.id,
    "total", config.totalOps,
    "compute", config.computeOps,
    "comm", config.communicationOps,
    "edges", config.edgeMessages,
    "mem", config.memoryOps,
    "barrier", config.barrierLoopOps,
    "stub", config.scpStubOps,
    "avoided", config.computationsAvoided,
    "verified", `${config.correctness.verifiedOutcomes}/${config.correctness.totalTasks}`,
    "probes", config.correctness.probesRejected,
    "bitExact", config.correctness.bitExactMatchRate,
    "per", config.opsPerVerifiedOutcome,
    "leverage", config.leverageVsBaseline,
    "comm%", config.communicationOverhead.percentOfTotal,
  );
}
console.log("prereg", report.preregistrationHash);
console.log("preregFile", report.preregistration_file_sha256);
console.log("body", report.fixture_sha256);
console.log("file", built.fileSha256);

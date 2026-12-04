/**
 * Seal the Virtual Silicon V0.4 pre-registration, then run the multi-cell arms.
 * The hash is sealed before any arm runs.
 * Run: npm run virtual-silicon:v0.4-benchmark
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  V04_FIXTURE_PATH,
  V04_PREREG_PATH,
  buildVirtualSiliconV04Fixture,
  sealVirtualSiliconV04Preregistration,
} from "../src/lib/capability/engine/virtual-silicon/benchmark-v04";

const root = join(import.meta.dirname, "..");
const sealed = sealVirtualSiliconV04Preregistration();
mkdirSync(dirname(join(root, V04_PREREG_PATH)), { recursive: true });
writeFileSync(join(root, V04_PREREG_PATH), sealed.text);
console.log("preregistration sealed", sealed.hash);

const built = buildVirtualSiliconV04Fixture();
if (built.preregText !== sealed.text || built.preregHash !== sealed.hash) {
  throw new Error("preregistration changed after it was sealed");
}
writeFileSync(join(root, V04_FIXTURE_PATH), built.text);

const report = JSON.parse(built.text) as {
  verdict: string;
  failing_clusters: string[];
  insufficient_clusters: string[];
  preregistrationHash: string;
  clusters: Array<{
    id: string;
    ran: boolean;
    verdict: string | null;
    leverageGvsB: number | null;
    leverageGvsBaseline: number | null;
    misses: number | null;
    hits: number | null;
    computationsAvoided_B: number | null;
    computationsAvoided_G: number | null;
    computationsAvoided_delta_G_minus_B: number | null;
    arms: Array<{
      id: string;
      aggregate: {
        totalOps: number;
        opsPerVerifiedOutcome: number;
        verifiedRatio: string;
        edgeMessages: number;
        interCellMessages: number;
        localEdgeMessages: number;
        communicationOps: number;
        communicationShareOfTotalOps: number;
        computationsAvoided: number;
        bitExactMatches: number;
        probesRejected: number;
        totalCells: number;
        faceMismatches: number;
        scpStubOps: number;
        recoveryOps: number;
        barrierLoopOps: number;
        faceOps: number;
      };
      perCell: Array<{
        cell: number;
        totalOps: number;
        opsPerVerifiedOutcome: number;
        edgeMessages: number;
        interCellMessages: number;
        communicationOps: number;
        communicationShareOfTotalOps: number;
        verifiedRatio: string;
      }>;
    }> | null;
  }>;
};

console.log("verdict", report.verdict, "failing", report.failing_clusters.join(",") || "none", "insufficient", report.insufficient_clusters.join(",") || "none");
for (const cluster of report.clusters) {
  console.log(
    cluster.id,
    "ran", cluster.ran,
    cluster.verdict,
    "leverageGvsB", cluster.leverageGvsB,
    "leverageGvsBaseline", cluster.leverageGvsBaseline,
    "misses", cluster.misses,
    "hits", cluster.hits,
    "avoidedB", cluster.computationsAvoided_B,
    "avoidedG", cluster.computationsAvoided_G,
    "delta", cluster.computationsAvoided_delta_G_minus_B,
  );
  for (const arm of cluster.arms ?? []) {
    const aggregate = arm.aggregate;
    console.log(
      " ",
      arm.id,
      "total", aggregate.totalOps,
      "per", aggregate.opsPerVerifiedOutcome,
      "verified", aggregate.verifiedRatio,
      "edges", aggregate.edgeMessages,
      "localEdges", aggregate.localEdgeMessages,
      "inter", aggregate.interCellMessages,
      "comm", aggregate.communicationOps,
      "share", aggregate.communicationShareOfTotalOps,
      "avoided", aggregate.computationsAvoided,
      "exact", `${aggregate.bitExactMatches}/${aggregate.totalCells}`,
      "probes", aggregate.probesRejected,
      "faceMismatch", aggregate.faceMismatches,
      "stub", aggregate.scpStubOps,
      "recovery", aggregate.recoveryOps,
      "barrier", aggregate.barrierLoopOps,
      "faceOps", aggregate.faceOps,
    );
    for (const cell of arm.perCell) {
      console.log(
        "   cell", cell.cell,
        "total", cell.totalOps,
        "per", cell.opsPerVerifiedOutcome,
        "verified", cell.verifiedRatio,
        "edges", cell.edgeMessages,
        "inter", cell.interCellMessages,
        "comm", cell.communicationOps,
        "share", cell.communicationShareOfTotalOps,
      );
    }
  }
}
console.log("prereg", report.preregistrationHash);
console.log("body", built.hash);
console.log("file", built.fileSha256);

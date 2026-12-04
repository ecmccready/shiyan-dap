/**
 * Seal the Virtual Silicon V0.5 pre-registration, then run Baseline, Arm B, and Arm G.
 * The hash is sealed before any arm runs.
 * Run: npm run virtual-silicon:v0.5-benchmark
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  V05_FIXTURE_PATH,
  V05_PREREG_PATH,
  buildVirtualSiliconV05Fixture,
  sealVirtualSiliconV05Preregistration,
} from "../src/lib/capability/engine/virtual-silicon/benchmark-v05";

const root = join(import.meta.dirname, "..");
const sealed = sealVirtualSiliconV05Preregistration();
mkdirSync(dirname(join(root, V05_PREREG_PATH)), { recursive: true });
writeFileSync(join(root, V05_PREREG_PATH), sealed.text);
console.log("preregistration sealed", sealed.hash);

const built = buildVirtualSiliconV05Fixture();
if (built.preregText !== sealed.text || built.preregHash !== sealed.hash) {
  throw new Error("preregistration changed after it was sealed");
}
writeFileSync(join(root, V05_FIXTURE_PATH), built.text);

const report = JSON.parse(built.text) as {
  verdict: string;
  leverageGvsB: number | null;
  leverageGvsBaseline: number | null;
  integer_test: string | null;
  misses: number;
  hits: number;
  computationsAvoided_B: number;
  computationsAvoided_G: number;
  computationsAvoided_delta_G_minus_B: number;
  preregistrationHash: string;
  v04_four_cell_context: {
    arm_b_totalOps: number;
    arm_g_totalOps: number;
    leverageGvsB: number;
    leverageGvsB_rounded_4dp: number;
    delta_arm_b_totalOps: number;
    delta_arm_g_totalOps: number;
    delta_leverageGvsB: number | null;
  };
  arms: Array<{
    id: string;
    aggregate: {
      totalOps: number;
      opsPerVerifiedOutcome: number;
      verifiedRatio: string;
      edgeMessages: number;
      interCellMessages: number;
      localEdgeMessages: number;
      directedInterCellTransmissions: number;
      communicationOps: number;
      communicationShareOfTotalOps: number;
      edgeNodeOps: number;
      edgeNodeMessages: number;
      edgeNodeShareOfTotalOps: number;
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
      edgeNodeOps: number;
      edgeNodeShareOfTotalOps: number;
      verifiedRatio: string;
    }>;
    edgeNodes: Array<{
      id: string;
      messagesTo: number;
      messagesFrom: number;
      ops: number;
    }>;
  }>;
};

console.log("verdict", report.verdict);
console.log(
  "leverageGvsB", report.leverageGvsB,
  "leverageGvsBaseline", report.leverageGvsBaseline,
  "integer", report.integer_test,
  "misses", report.misses,
  "hits", report.hits,
  "avoidedB", report.computationsAvoided_B,
  "avoidedG", report.computationsAvoided_G,
  "delta", report.computationsAvoided_delta_G_minus_B,
);
const context = report.v04_four_cell_context;
console.log(
  "v04-context",
  "B", context.arm_b_totalOps,
  "G", context.arm_g_totalOps,
  "leverage", context.leverageGvsB,
  "rounded4", context.leverageGvsB_rounded_4dp,
  "deltaB", context.delta_arm_b_totalOps,
  "deltaG", context.delta_arm_g_totalOps,
  "deltaLeverage", context.delta_leverageGvsB,
);
for (const arm of report.arms) {
  const aggregate = arm.aggregate;
  console.log(
    arm.id,
    "total", aggregate.totalOps,
    "per", aggregate.opsPerVerifiedOutcome,
    "verified", aggregate.verifiedRatio,
    "exact", `${aggregate.bitExactMatches}/${aggregate.totalCells}`,
    "probes", aggregate.probesRejected,
    "faceMismatch", aggregate.faceMismatches,
    "edges", aggregate.edgeMessages,
    "localEdges", aggregate.localEdgeMessages,
    "inter", aggregate.interCellMessages,
    "directed", aggregate.directedInterCellTransmissions,
    "comm", aggregate.communicationOps,
    "commShare", aggregate.communicationShareOfTotalOps,
    "nodeOps", aggregate.edgeNodeOps,
    "nodeMsgs", aggregate.edgeNodeMessages,
    "nodeShare", aggregate.edgeNodeShareOfTotalOps,
    "avoided", aggregate.computationsAvoided,
    "stub", aggregate.scpStubOps,
    "recovery", aggregate.recoveryOps,
    "barrier", aggregate.barrierLoopOps,
    "faceOps", aggregate.faceOps,
  );
  for (const cell of arm.perCell) {
    console.log(
      " cell", cell.cell,
      "total", cell.totalOps,
      "per", cell.opsPerVerifiedOutcome,
      "verified", cell.verifiedRatio,
      "edges", cell.edgeMessages,
      "inter", cell.interCellMessages,
      "comm", cell.communicationOps,
      "commShare", cell.communicationShareOfTotalOps,
      "nodeOps", cell.edgeNodeOps,
      "nodeShare", cell.edgeNodeShareOfTotalOps,
    );
  }
  for (const node of arm.edgeNodes) {
    console.log(" node", node.id, "to", node.messagesTo, "from", node.messagesFrom, "ops", node.ops);
  }
}
console.log("prereg", report.preregistrationHash);
console.log("body", built.hash);
console.log("file", built.fileSha256);

/**
 * Check script for M615 - Open-Ended Domain Transfer (CPU_LIVE).
 */
import { buildM615Manifest, verifyM615Manifest } from "../src/lib/material-z-frontiers/m615-open-ended-domain-transfer";

const t0 = Date.now();
const m = buildM615Manifest();
const check = verifyM615Manifest(m);

console.log("M615 open-ended domain transfer");
console.log("  sourceFamilies=" + m.transferredFamiliesFromEnv1.join(","));
console.log("  sourceTotal=" + String(m.source.cSourceTotal));
for (const r of [...m.coldTargets, ...m.transferTargets]) {
  console.log(
    "  ",
    r.mode,
    r.envId,
    "families=" + r.appliedFamilies.join("+"),
    "cInd+cCon=" + String(r.cInductionPlusConstruct),
    "execB=" + String(r.cExecBaseline),
    "execS=" + String(r.cExecSuccessor),
    "N*=" + String(r.breakEvenNStar),
    "N1=" + r.singleRun.verdict + "(" + String(r.singleRun.successorAdvantage) + ")",
    "N10=" + r.atN10.verdict + "(" + String(r.atN10.successorAdvantage) + ")",
    "exact=" + String(r.oracleExact),
  );
}
console.log("  coldAggregate cInd+cCon=" + String(m.coldAggregate.cInductionPlusConstruct) + " N*=" + String(m.coldAggregate.breakEvenNStar) + " N1=" + m.coldAggregate.singleRun.verdict + " N10=" + m.coldAggregate.atN10.verdict);
console.log("  transferAggregate cInd+cCon=" + String(m.transferAggregate.cInductionPlusConstruct) + " N*=" + String(m.transferAggregate.breakEvenNStar) + " N1=" + m.transferAggregate.singleRun.verdict + "(" + String(m.transferAggregate.singleRun.successorAdvantage) + ") N10=" + m.transferAggregate.atN10.verdict + "(" + String(m.transferAggregate.atN10.successorAdvantage) + ")");
console.log("  reduction=" + String(m.inductionPlusConstructReduction));
console.log("  oodAbstained=" + String(m.oodAbstained) + " wastedReduction=" + String(m.oodWastedExplorationReduction) + " oodColdWaste=" + String(m.oodCold.wastedExplorationCost) + " oodTransferWaste=" + String(m.oodTransfer.wastedExplorationCost));
console.log("  status=" + m.transferStatus);
console.log("  m615ManifestSha256=" + m.m615ManifestSha256);
console.log("  elapsedMs=" + String(Date.now() - t0));

if (!check.accepted || m.transferStatus !== "M615_OPEN_ENDED_DOMAIN_TRANSFER_VERIFIED") {
  console.error("M615 FAIL:", check.rejectionCodes);
  process.exit(1);
}
console.log("M615 PASS: open-ended domain transfer (CPU_LIVE)");

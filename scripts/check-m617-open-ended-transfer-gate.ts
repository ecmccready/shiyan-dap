/**
 * Check script for M617 - Open-Ended Transfer Gate (CPU_LIVE).
 */
import { buildM617Manifest, verifyM617Manifest } from "../src/lib/material-z-frontiers/m617-open-ended-transfer-gate";

const t0 = Date.now();
const m = buildM617Manifest();
const check = verifyM617Manifest(m);

console.log("M617 open-ended transfer gate");
for (const c of m.conditions) {
  console.log("  ", c.conditionId, "passed=" + String(c.passed));
}
for (const p of m.probes) {
  console.log("  ", p.probeId, "rejected=" + String(p.rejected), p.rejectionCodes.join(","));
}
console.log("  conditions=" + String(m.conditionsPassed) + "/" + String(m.conditionCount));
console.log("  probesRejected=" + String(m.probesRejected) + "/" + String(m.probeCount));
console.log("  frontiersMerkleRoot=" + m.frontiersMerkleRoot);
console.log("  openEndedGateSha256=" + m.openEndedGateSha256);
console.log("  VERDICT: " + m.verdict);
console.log("  m617ManifestSha256=" + m.m617ManifestSha256);
console.log("  elapsedMs=" + String(Date.now() - t0));

if (!check.accepted || m.verdict !== "FRONTIER_OPEN_ENDED_TRANSFER_VERIFIED") {
  console.error("M617 FAIL:", check.rejectionCodes);
  process.exit(1);
}
console.log("M617 PASS: open-ended transfer gate");

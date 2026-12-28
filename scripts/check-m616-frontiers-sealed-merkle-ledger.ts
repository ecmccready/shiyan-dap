/**
 * Check script for M616 - Full-stack sealed Frontiers Merkle ledger.
 */
import { buildM616Manifest, verifyM616Manifest } from "../src/lib/material-z-frontiers/m616-frontiers-sealed-merkle-ledger";

const t0 = Date.now();
const m = buildM616Manifest();
const check = verifyM616Manifest(m);

console.log("M616 frontiers sealed Merkle ledger");
console.log("  lineage=" + m.lineageChain.join(" -> "));
for (const a of m.anchors) {
  console.log("  ANCHOR", a.label, a.merkleRootSha256, "matched=" + String(a.matched));
}
console.log("  m600E3MerkleRoot=" + m.m600E3MerkleRoot);
console.log("  frontiersMerkleRoot=" + m.frontiersMerkleRoot);
console.log("  inclusionProofs=" + String(m.lineage.verifiedInclusionProofCount) + "/" + String(m.lineage.leafCount));
console.log("  hashChainVerified=" + String(m.hashChainVerified));
console.log("  status=" + m.ledgerStatus);
console.log("  m616ManifestSha256=" + m.m616ManifestSha256);
console.log("  elapsedMs=" + String(Date.now() - t0));

if (!check.accepted || m.ledgerStatus !== "M616_FRONTIERS_SEALED_MERKLE_LEDGER_VERIFIED") {
  console.error("M616 FAIL:", check.rejectionCodes);
  process.exit(1);
}
if (Date.now() - t0 >= 5000) {
  console.error("M616 FAIL: exceeded 5s budget");
  process.exit(1);
}
console.log("M616 PASS: full-stack sealed Frontiers Merkle ledger");

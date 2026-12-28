/**
 * Check script for M632 - Full-Stack Sealed Enterprise Merkle Ledger.
 */
import { buildM632Manifest, verifyM632Manifest } from "../src/lib/enterprise-runtime/m632-enterprise-sealed-merkle-ledger";

const t0 = Date.now();
const m = buildM632Manifest();
const check = verifyM632Manifest(m);

console.log("M632 enterprise sealed Merkle ledger");
console.log("  lineage=" + m.lineageChain.join(" -> "));
for (const a of m.anchors) console.log("  ANCHOR " + a.label + " " + a.merkleRootSha256 + " live=" + String(a.recomputedLive) + " matched=" + String(a.matched));
console.log("  m600E3MerkleRoot=" + m.m600E3MerkleRoot);
console.log("  m616FrontiersMerkleRoot=" + m.m616FrontiersMerkleRoot);
console.log("  enterpriseMerkleRoot=" + m.enterpriseMerkleRoot);
console.log("  inclusionProofs=" + String(m.verifiedInclusionProofCount) + "/" + String(m.leafCount));
console.log("  hashChainVerified=" + String(m.hashChainVerified));
console.log("  status=" + m.ledgerStatus);
console.log("  m632ManifestSha256=" + m.m632ManifestSha256);
console.log("  elapsedMs=" + String(Date.now() - t0));

if (!check.accepted || m.ledgerStatus !== "M632_ENTERPRISE_SEALED_MERKLE_LEDGER_VERIFIED") {
  console.error("M632 FAIL:", check.rejectionCodes);
  process.exit(1);
}
if (Date.now() - t0 >= 5000) {
  console.error("M632 FAIL: exceeded 5s budget");
  process.exit(1);
}
console.log("M632 PASS: full-stack sealed Enterprise Merkle ledger");

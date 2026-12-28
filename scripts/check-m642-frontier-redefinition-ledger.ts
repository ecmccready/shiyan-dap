import {
  buildM642LedgerManifest,
  verifyMerkleInclusionProof,
} from "@/lib/frontier-redefinition/m642-frontier-redefinition-ledger";

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(`M642 check failed: ${message}`);
  }
}

const l1 = buildM642LedgerManifest();
const l2 = buildM642LedgerManifest();

assert(
  l1.frontierRedefinitionMerkleRoot === l2.frontierRedefinitionMerkleRoot,
  "frontierRedefinitionMerkleRoot must be deterministic",
);
assert(l1.ledgerSha256 === l2.ledgerSha256, "ledgerSha256 must be deterministic");
assert(
  l1.status === "FRONTIER_REDEFINITION_LEDGER_SEALED",
  `unexpected status: ${l1.status}`,
);
assert(l1.leafCount === 6 && l1.allProofsVerified, "all 6 leaf proofs must verify");
for (const leaf of l1.leaves) {
  assert(
    verifyMerkleInclusionProof(
      leaf.leafHash,
      leaf.proof,
      l1.frontierRedefinitionMerkleRoot,
    ),
    `leaf proof failed for ${leaf.leafId}`,
  );
}
assert(
  l1.tamperSuite.totalProbes === 6 &&
    l1.tamperSuite.rejectedCount === 6 &&
    l1.tamperSuite.allRejected,
  `expected 6/6 tamper rejections, got ${l1.tamperSuite.rejectedCount}/${l1.tamperSuite.totalProbes}`,
);

console.log(
  JSON.stringify(
    {
      milestone: l1.milestone,
      status: l1.status,
      leafCount: l1.leafCount,
      allProofsVerified: l1.allProofsVerified,
      tamperRejected: `${l1.tamperSuite.rejectedCount}/${l1.tamperSuite.totalProbes}`,
      frontierRedefinitionMerkleRoot: l1.frontierRedefinitionMerkleRoot,
      ledgerSha256: l1.ledgerSha256,
    },
    null,
    2,
  ),
);

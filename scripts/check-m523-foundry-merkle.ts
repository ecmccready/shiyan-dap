/**
 * M523 verification suite: Virtual Silicon Foundry Merkle lineage and inclusion proofs.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM523FoundryMerkleManifest,
  verifyM523FoundryMerkleManifest,
  verifyFoundryInclusionProof,
} from "../src/lib/virtual-silicon-foundry/m523-foundry-merkle";

const FILES = [
  "src/lib/virtual-silicon-foundry/m523-foundry-merkle.ts",
  "scripts/check-m523-foundry-merkle.ts",
];

async function main(): Promise<void> {
  const m = await buildM523FoundryMerkleManifest();
  const v = await verifyM523FoundryMerkleManifest(m);
  assert.equal(v.accepted, true, "verification: " + v.rejectionCodes.join(","));
  assert.equal(m.lineage.leafCount, 8);
  assert.equal(m.lineage.allInclusionProofsVerified, true);
  assert.equal(m.lineage.verifiedInclusionProofCount, 8);
  assert.equal(m.allCanonicalPrefixesMatched, true, "canonical prefixes");
  assert.equal(m.upstreamArtifactsVerified, true);
  assert.deepEqual(
    m.lineage.leaves.map((l) => l.milestone),
    ["M521", "M522", "M380", "M400", "M421", "M440", "M456", "M481"],
  );
  for (const p of m.lineage.inclusionProofs) {
    assert.equal(verifyFoundryInclusionProof(p, m.lineage.merkleRootSha256, 8).accepted, true, p.leafId);
  }

  const m2 = await buildM523FoundryMerkleManifest();
  assert.equal(m.lineage.merkleRootSha256, m2.lineage.merkleRootSha256, "root deterministic");
  assert.equal(m.m523FoundryMerkleManifestSha256, m2.m523FoundryMerkleManifestSha256, "manifest deterministic");

  const leaf0 = m.lineage.leaves[0];
  const flipped = (leaf0.anchorSha256.startsWith("0") ? "1" : "0") + leaf0.anchorSha256.slice(1);
  const tamperedLeaf = {
    ...m,
    lineage: { ...m.lineage, leaves: m.lineage.leaves.map((l, i) => (i === 0 ? { ...l, anchorSha256: flipped } : l)) },
  };
  assert.equal((await verifyM523FoundryMerkleManifest(tamperedLeaf)).accepted, false, "tampered leaf rejected");

  const proof0 = m.lineage.inclusionProofs[0];
  const badSibling = (proof0.steps[0].siblingSha256.startsWith("0") ? "1" : "0") + proof0.steps[0].siblingSha256.slice(1);
  const badProof = { ...proof0, steps: proof0.steps.map((s, i) => (i === 0 ? { ...s, siblingSha256: badSibling } : s)) };
  assert.equal(verifyFoundryInclusionProof(badProof, m.lineage.merkleRootSha256, 8).accepted, false, "tampered proof rejected");

  assert.equal(
    (await verifyM523FoundryMerkleManifest({ ...m, honesty: { ...m.honesty, canOverrideCpuGate: true } })).accepted,
    false,
  );

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  for (const rel of FILES) {
    const t = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(t), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M523 PASS: foundry Merkle lineage");
  console.log("  merkleRootSha256=" + m.lineage.merkleRootSha256);
  console.log("  manifestSha256=" + m.m523FoundryMerkleManifestSha256);
  for (const r of m.canonicalUpstreamRoots) console.log("  " + r.milestone + " " + r.merkleRootSha256 + " prefixMatched=" + r.prefixMatched);
  console.log("  verifiedInclusionProofCount=" + m.lineage.verifiedInclusionProofCount);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});

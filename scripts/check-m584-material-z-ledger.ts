/**
 * M584 verification suite: hash-chained Computational Material Z sealed ledger + Merkle lineage.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { M584_NEW_FILES, buildM584Manifest, verifyM584Manifest, verifyMaterialZHashChain } from "../src/lib/material-z/m584-material-z-sealed-ledger";

function flip(hex: string): string {
  return (hex.startsWith("0") ? "1" : "0") + hex.slice(1);
}

function main(): void {
  const started = Date.now();
  const m = buildM584Manifest();
  const v = verifyM584Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal(buildM584Manifest().m584ManifestSha256, m.m584ManifestSha256, "deterministic");
  assert.equal(verifyMaterialZHashChain(m.ledger), true, "hash chain");
  assert.equal(m.ledger.entries.length, 11);
  assert.equal(m.lineage.allInclusionProofsVerified, true);
  assert.equal(m.lineage.verifiedInclusionProofCount, m.lineage.leafCount);
  assert.equal(m.lineage.leafCount, m.ledger.entries.length + 7);
  assert.equal(m.lineage.allCanonicalPrefixesMatched, true);
  assert.equal(m.canonicalUpstreamRoots[0].canonicalPrefix, "ea7dab4b");
  assert.equal(m.canonicalUpstreamRoots[6].canonicalPrefix, "ddf4a79d");

  const tamperedEntry = JSON.parse(JSON.stringify(m)) as typeof m & { ledger: { entries: { entrySha256: string }[] } };
  tamperedEntry.ledger.entries[2].entrySha256 = flip(tamperedEntry.ledger.entries[2].entrySha256);
  assert.equal(verifyM584Manifest(tamperedEntry).accepted, false, "tampered entry rejected");
  const tamperedProof = JSON.parse(JSON.stringify(m)) as typeof m & { lineage: { inclusionProofs: { leafHashSha256: string }[] } };
  tamperedProof.lineage.inclusionProofs[0].leafHashSha256 = flip(tamperedProof.lineage.inclusionProofs[0].leafHashSha256);
  assert.equal(verifyM584Manifest(tamperedProof).accepted, false, "tampered proof rejected");
  assert.equal(verifyM584Manifest({ ...m, honesty: { ...m.honesty, physicalMaterialClaimed: true } }).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M584_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M584 PASS: hash-chained Computational Material Z sealed ledger");
  m.ledger.entries.forEach((e) => console.log("  ENTRY " + e.index + " " + e.kind + " " + e.entrySha256.slice(0, 16)));
  console.log("  ledgerHeadSha256=" + m.ledger.headSha256);
  console.log("  merkleRootSha256=" + m.lineage.merkleRootSha256);
  console.log("  inclusionProofs=" + m.lineage.verifiedInclusionProofCount + "/" + m.lineage.leafCount);
  console.log("  upstream=" + m.canonicalUpstreamRoots.map((u) => u.milestone + ":" + u.canonicalPrefix + (u.prefixMatched ? "" : "!MISMATCH")).join(" "));
  console.log("  m584ManifestSha256=" + m.m584ManifestSha256);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}

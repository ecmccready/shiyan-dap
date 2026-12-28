/**
 * M600 verification suite: full-stack sealed E3 Merkle lineage ledger.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { M600_NEW_FILES, buildM600Manifest, verifyE3HashChain, verifyM600Manifest } from "../src/lib/material-z-e3/m600-e3-sealed-merkle-ledger";

function flip(hex: string): string {
  return (hex.startsWith("0") ? "1" : "0") + hex.slice(1);
}

function main(): void {
  const started = Date.now();
  const m = buildM600Manifest();
  const v = verifyM600Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal((buildM600Manifest()).m600ManifestSha256, m.m600ManifestSha256, "deterministic");
  assert.equal(m.ledgerStatus, "E3_SEALED_MERKLE_LEDGER_VERIFIED");
  assert.equal(verifyE3HashChain(m.ledger), true);
  assert.equal(m.allAnchorsMatched, true, "anchors: " + m.anchors.map((a) => a.milestone + ":" + a.matched).join(" "));
  assert.equal(m.anchors.map((a) => a.milestone).join(" -> "), "M380 -> M400 -> M421 -> M440 -> M456 -> M481 -> M501 -> M523 -> M562 -> M584");
  assert.equal(m.lineage.allInclusionProofsVerified, true);
  assert.equal(m.lineage.verifiedInclusionProofCount, m.lineage.leafCount);
  assert.equal(m.lineage.inclusionProofVerificationRate, 1);
  assert.equal(m.lineage.leafCount, m.ledger.entries.length + m.anchors.length);
  assert.equal(m.e3MerkleRoot, m.lineage.e3MerkleRoot);

  const tamperedRoot = JSON.parse(JSON.stringify(m)) as typeof m & { e3MerkleRoot: string };
  tamperedRoot.e3MerkleRoot = flip(tamperedRoot.e3MerkleRoot);
  assert.equal((verifyM600Manifest(tamperedRoot)).accepted, false, "corrupted root rejected");
  const tamperedEntry = JSON.parse(JSON.stringify(m)) as typeof m & { ledger: { entries: { entrySha256: string }[] } };
  tamperedEntry.ledger.entries[1].entrySha256 = flip(tamperedEntry.ledger.entries[1].entrySha256);
  assert.equal((verifyM600Manifest(tamperedEntry)).accepted, false, "tampered entry rejected");
  assert.equal((verifyM600Manifest({ ...m, honesty: { ...m.honesty, physicalChipStatus: "ESTABLISHED" } })).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M600_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M600 PASS: full-stack sealed E3 Merkle lineage ledger");
  console.log("  lineage=" + m.lineageChain.join(" -> "));
  for (const a of m.anchors) console.log("  ANCHOR " + a.label + " " + a.merkleRootSha256 + " live=" + a.recomputedLive + " matched=" + a.matched);
  m.ledger.entries.forEach((e) => console.log("  ENTRY " + e.index + " " + e.kind + " " + e.entrySha256.slice(0, 16)));
  console.log("  ledgerHeadSha256=" + m.ledger.headSha256);
  console.log("  e3MerkleRoot=" + m.e3MerkleRoot);
  console.log("  inclusionProofs=" + m.lineage.verifiedInclusionProofCount + "/" + m.lineage.leafCount);
  console.log("  m600ManifestSha256=" + m.m600ManifestSha256);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}

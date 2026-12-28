import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M608_NEW_FILES,
  buildM608ContractManifest,
  verifyM608ContractManifest,
} from "../src/lib/material-z-frontiers/m608-frontier-l3-contract";

function flip(hex: string): string {
  return (hex[0] === "0" ? "1" : "0") + hex.slice(1);
}

function main(): void {
  const m1 = buildM608ContractManifest();
  const m2 = buildM608ContractManifest();
  assert.equal(m1.m608ManifestSha256, m2.m608ManifestSha256, "deterministic manifest hash");
  assert.equal(m1.frontiers.length, 3, "three post-L2 frontiers formalized");
  assert.equal(m1.baselineAccepted, true, "honest baseline claim accepted");
  assert.equal(m1.overclaimProbesTotal, 12, "12 overclaim probes");
  assert.equal(m1.overclaimProbesRejected, 12, "12/12 overclaim probes rejected");
  assert.equal(verifyM608ContractManifest(m1).accepted, true, "manifest verifies");

  // Tamper checks
  assert.equal(
    verifyM608ContractManifest({ ...m1, m608ManifestSha256: flip(m1.m608ManifestSha256) }).accepted,
    false,
    "flipped hash rejected"
  );
  assert.equal(
    verifyM608ContractManifest({ ...m1, honesty: { ...m1.honesty, physicalChipStatus: "ESTABLISHED" } }).accepted,
    false,
    "tampered physicalChipStatus rejected"
  );
  assert.equal(verifyM608ContractManifest(null).accepted, false, "null rejected");

  // Banned-term & isolation scan
  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M608_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
    for (const other of ["m613", "m614", "m615", "m616", "m617", "m618", "m619", "m620", "m621", "m622"]) {
      assert.equal(new RegExp("from\\s+[\"'][^\"']*" + other).test(text), false, "no import of " + other);
    }
  }

  console.log("M608 PASS: Post-L2 Frontiers contract & 12/12 overclaim guard verified");
  console.log("  frontiers=" + m1.frontiers.map((f) => f.id).join(","));
  console.log("  overclaimRejected=" + m1.overclaimProbesRejected + "/" + m1.overclaimProbesTotal);
  console.log("  sha256=" + m1.m608ManifestSha256);
}

main();

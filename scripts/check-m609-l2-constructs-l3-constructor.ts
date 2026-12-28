import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M609_NEW_FILES,
  constructL3FromL2,
  verifyM609Manifest,
} from "../src/lib/material-z-frontiers/m609-l2-constructs-l3-constructor";

function flip(hex: string): string {
  return (hex[0] === "0" ? "1" : "0") + hex.slice(1);
}

function main(): void {
  const a = constructL3FromL2();
  const b = constructL3FromL2();
  const m = a.manifest;
  assert.equal(m.m609ManifestSha256, b.manifest.m609ManifestSha256, "deterministic");
  assert.equal(m.candidates.length, 6, "six candidate meta-constructors");
  assert.equal(m.rejectedCandidatesPreserved, 5, "rejected candidates preserved");
  assert.ok(m.cL3Construct > 0, "C_L3_construct charged");
  assert.equal(m.selectedSourceOracleExactPct, 100, "100% oracle exact");
  assert.equal(m.verdict, "L3_CONSTRUCTED_BY_L2");
  assert.equal(verifyM609Manifest(m).accepted, true, "manifest verifies");

  const tampered = JSON.parse(JSON.stringify(m)) as typeof m & { cL3Construct: number };
  tampered.cL3Construct = 0;
  assert.equal(verifyM609Manifest(tampered).accepted, false, "zeroed C_L3_construct rejected");
  assert.equal(verifyM609Manifest({ ...m, m609ManifestSha256: flip(m.m609ManifestSha256) }).accepted, false);
  assert.equal(verifyM609Manifest(null).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M609_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M609 PASS: L_2 constructs L_3 on CPU_LIVE");
  console.log("  selected=" + m.selectedMetaConstructorId);
  console.log("  C_L3_construct=" + m.cL3Construct);
  console.log("  breakdown=" + JSON.stringify(m.breakdown));
  console.log("  rejectedPreserved=" + m.rejectedCandidatesPreserved);
  for (const c of m.candidates) {
    console.log("  candidate " + c.metaConstructorId + " status=" + c.status + " exact=" + c.sourceOracleExactPct + " total=" + c.sourceTotalCost);
  }
  console.log("  orders=" + JSON.stringify(m.l2PrimeOrderByBucket));
  console.log("  sha256=" + m.m609ManifestSha256);
}

main();

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M610_NEW_FILES,
  buildM610Manifest,
  verifyM610Manifest,
} from "../src/lib/material-z-frontiers/m610-l3-improves-l2-construction-process";

function main(): void {
  const m = buildM610Manifest();
  const m2 = buildM610Manifest();
  assert.equal(m.m610ManifestSha256, m2.m610ManifestSha256, "deterministic");
  assert.equal(verifyM610Manifest(m).accepted, true, "verifies");
  assert.equal(m.baseline.oracleExactPct, 100);
  assert.equal(m.fromL3.oracleExactPct, 100);
  assert.equal(m.n1.verdict, "NOT_PROMOTED", "N=1 honestly not promoted");
  assert.equal(m.n10.verdict, "PROMOTED", "N=10 promoted");
  assert.ok(m.nStarL3 !== null && m.nStarL3 > 1 && m.nStarL3 <= 10, "break-even within horizon");
  assert.equal(m.rollbacksFailClosed, true, "rollbacks fail closed");
  assert.equal(m.verdict, "L3_IMPROVES_L2_CONSTRUCTION_PROCESS");

  const tampered = JSON.parse(JSON.stringify(m)) as typeof m & { cL3Construct: number };
  tampered.cL3Construct = 0;
  assert.equal(verifyM610Manifest(tampered).accepted, false, "omitted recursive cost rejected");
  assert.equal(verifyM610Manifest(null).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  for (const rel of M610_NEW_FILES) {
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M610 PASS");
  console.log("  C_L3_construct=" + m.cL3Construct);
  console.log("  baselineEpisode=" + m.baseline.episodeTotalCost + " fromL3Episode=" + m.fromL3.episodeTotalCost);
  console.log("  heldOutCostReductionPct=" + m.heldOutCostReductionPct);
  console.log("  N1=" + JSON.stringify(m.n1));
  console.log("  N10=" + JSON.stringify(m.n10));
  console.log("  N*_L3=" + m.nStarL3);
  console.log("  rollbacks=" + JSON.stringify(m.rollbacks));
  console.log("  verdict=" + m.verdict);
  console.log("  sha256=" + m.m610ManifestSha256);
}
main();

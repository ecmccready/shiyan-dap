/**
 * M566 verification suite: OOD non-win preservation audit.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { M566_NEW_FILES, buildM566Manifest, verifyM566Manifest } from "../src/lib/multigen-successor/m566-ood-nonwin-preservation-audit";

function main(): void {
  const started = Date.now();
  const m = buildM566Manifest();
  const v = verifyM566Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal(m.arms.length, 3);
  for (const arm of m.arms) {
    assert.equal(arm.controlCount, 2);
    for (const c of arm.controls) {
      assert.equal(c.baselineRetained, true, "baseline retained " + c.familyId + " " + arm.mode);
      assert.equal(c.preservedVisible, true);
      assert.equal(c.silentlyDropped, false);
      assert.equal(c.verdictN1, "NOT_PROMOTED");
      assert.equal(c.verdictN10, "NOT_PROMOTED");
      assert.equal(c.advantage.breakEvenNStar, null);
      assert.equal(c.advantage.oracleExact, true);
    }
  }
  assert.equal(m.nonWinsPreserved, true);
  assert.equal(buildM566Manifest().m566ManifestSha256, m.m566ManifestSha256);
  assert.equal(verifyM566Manifest({ ...m, nonWinsPreserved: false }).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M566_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M566 PASS: OOD non-win preservation audit on CPU_LIVE");
  for (const arm of m.arms) {
    console.log("  ARM " + arm.mode + " explored=" + arm.exploredCandidates + " wasted=" + arm.wastedExplorationCost + " C_construct=" + arm.cConstruct + " lookup=" + arm.ledgerLookup + " retained=" + arm.allBaselineRetained + " notPromoted=" + arm.allHonestlyNotPromoted);
    for (const c of arm.controls) {
      console.log("    " + c.familyId + " retained=" + c.construction.selectedStrategy + " rejectedNotCheaper=" + c.rejectedNotCheaper + " rejectedNotExact=" + c.rejectedNotExact + " skipped=" + c.skippedByPrior + " wasted=" + c.wastedExplorationCost + " C_construct=" + c.cConstruct + " N*=" + c.advantage.breakEvenNStar + " N=1 " + c.advantage.singleRun.successorAdvantage + " " + c.verdictN1 + " N=10 " + c.advantage.atN10.successorAdvantage + " " + c.verdictN10);
      for (const k of c.construction.candidates) console.log("      " + k.strategyId + " " + k.status + " cost=" + k.executionCost.total + " exact=" + k.oracleExact);
    }
  }
  console.log("  effect " + JSON.stringify(m.negativePriorEffect));
  console.log("  m566ManifestSha256=" + m.m566ManifestSha256);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}

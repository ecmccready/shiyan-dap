/**
 * M565 verification suite: Generation 3 (M_2 -> M_3) on deep-unseen compositional families.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { M565_NEW_FILES, buildM565Manifest, verifyM565Manifest } from "../src/lib/multigen-successor/m565-gen3-compositional-successor";

function main(): void {
  const started = Date.now();
  const m = buildM565Manifest();
  const v = verifyM565Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal(m.taxonomyDisjoint, true);
  assert.equal(m.arms.length, 3);
  for (const arm of m.arms) {
    assert.equal(arm.constructions.length, 4);
    assert.equal(arm.oracleExactCount, 4, "4/4 oracle exact " + arm.mode);
    for (const c of arm.constructions) {
      const b = c.constructionBreakdown;
      assert.equal(b.synthesis + b.exploration + b.oracleChecks + b.ledgerLookup, c.constructionCost.total, "cost conservation");
      if (arm.mode === "COLD_START") assert.equal(b.ledgerLookup, 0);
      else assert.ok(b.ledgerLookup > 0, "lookup charged");
    }
  }
  assert.equal(buildM565Manifest().m565ManifestSha256, m.m565ManifestSha256);
  assert.equal(verifyM565Manifest({ ...m, m564ManifestSha256: "0".repeat(64) }).accepted, false);
  assert.equal(verifyM565Manifest({ ...m, honesty: { ...m.honesty, liveHardwareMeasured: true } }).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M565_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M565 PASS: Generation 3 (M_2 -> M_3) deep-unseen compositional successor on CPU_LIVE");
  for (const arm of m.arms) {
    console.log("  ARM " + arm.mode + " source=" + arm.experienceSource + " C_construct=" + arm.arm.cConstruct + " lookup=" + arm.arm.ledgerLookup + " explored=" + arm.arm.exploredCandidates + " hits=" + arm.arm.verifiedHits + "/4 oracleExact=" + arm.oracleExactCount + "/4");
    for (const a of arm.advantages) {
      console.log("    " + a.familyId + " " + a.baselineStrategy + " -> " + a.successorStrategy + " C_exec " + a.cExecBaseline + " -> " + a.cExecSuccessor + " C_construct=" + a.cConstruct + " execOnly=" + a.executionOnlyAdvantage + " N*=" + a.breakEvenNStar + " N=1 " + a.singleRun.successorAdvantage + " " + a.singleRun.verdict + " N=10 " + a.atN10.successorAdvantage + " " + a.atN10.verdict);
    }
    const g = arm.aggregate;
    console.log("    AGG C_exec " + g.cExecBaseline + " -> " + g.cExecSuccessor + " execOnly=" + g.executionOnlyAdvantage + " C_construct=" + g.cConstruct + " N*=" + g.breakEvenNStar + " N=1 " + g.singleRun.successorAdvantage + " " + g.singleRun.verdict + " N=10 " + g.atN10.successorAdvantage + " " + g.atN10.verdict);
  }
  console.log("  comparison " + JSON.stringify(m.comparison));
  console.log("  m565ManifestSha256=" + m.m565ManifestSha256);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}

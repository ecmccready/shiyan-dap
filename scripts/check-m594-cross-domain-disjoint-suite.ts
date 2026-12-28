/**
 * M594 verification suite: cross-domain disjoint CPU_LIVE problem suite for Material Z E3.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { M594_NEW_FILES, buildM594Manifest, verifyM594Manifest } from "../src/lib/material-z-e3/m594-cross-domain-disjoint-suite";

function main(): void {
  const started = Date.now();
  const m = buildM594Manifest();
  const v = verifyM594Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal(buildM594Manifest().m594ManifestSha256, m.m594ManifestSha256, "deterministic");
  assert.equal(m.suiteStatus, "CROSS_DOMAIN_SUITE_DISJOINT_AND_ORACLE_SEALED");
  assert.equal(m.domains.length, 5);
  assert.equal(m.corePairCount, 6);
  assert.equal(m.corePairsDisjoint, 6, "6/6 core pairs disjoint");
  assert.equal(m.oodPairCount, 4);
  assert.equal(m.oodPairsDisjoint, 4, "OOD disjoint from all core domains");
  assert.equal(m.allBaselinesOracleExact, true);
  assert.equal(m.allFiveTermConserved, true);
  assert.equal(m.oodHasNoCheaperExactSeedStrategy, true);
  for (const d of m.domains) {
    assert.equal(d.baselineOracleExact, true, "baseline exact " + d.domain);
    if (d.role !== "OOD_CONTROL") assert.ok(d.cheaperExactSeedStrategies >= 1, "improvable " + d.domain);
    const approx = d.seedCatalog.filter((s) => s.pipeline.includes("APPROXIMATE_TRUNCATION"));
    for (const s of approx) assert.equal(s.oracleExact, false, "approximation rejected by oracle " + s.strategyId);
  }
  assert.equal(verifyM594Manifest({ ...m, m593ManifestSha256: "0".repeat(64) }).accepted, false);
  assert.equal(verifyM594Manifest({ ...m, suiteStatus: "FAIL" }).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M594_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M594 PASS: cross-domain disjoint CPU_LIVE suite (4 core domains + irreducible OOD control, independent SHA-256 oracles)");
  for (const d of m.domains) {
    console.log("  " + d.domain + " role=" + d.role + " kind=" + d.problemKind + " baseline=" + d.baselineStrategyId + " C_exec=" + d.baselineExecutionCost.total + " exactSeeds=" + d.exactSeedStrategies + "/" + d.seedCatalog.length + " cheaperExactSeeds=" + d.cheaperExactSeedStrategies + " input=" + d.inputSha256.slice(0, 12) + " oracle=" + d.oracleSha256.slice(0, 12));
    for (const s of d.seedCatalog) console.log("      " + s.strategyId + " [" + s.pipeline.join("+") + "] C_exec=" + s.executionCost.total + " exact=" + s.oracleExact + " cheaper=" + s.cheaperThanBaseline);
  }
  console.log("  core pairs disjoint " + m.corePairsDisjoint + "/" + m.corePairCount + "; OOD pairs disjoint " + m.oodPairsDisjoint + "/" + m.oodPairCount);
  console.log("  m594ManifestSha256=" + m.m594ManifestSha256);
  console.log("  " + m.honestyFooter);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}

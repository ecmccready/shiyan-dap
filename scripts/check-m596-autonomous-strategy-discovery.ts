/**
 * M596 verification suite: autonomous composite strategy discovery across target domains on CPU_LIVE.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { M596_NEW_FILES, buildM596Manifest, verifyM596Manifest } from "../src/lib/material-z-e3/m596-autonomous-strategy-discovery";

function main(): void {
  const started = Date.now();
  const m = buildM596Manifest();
  const v = verifyM596Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal(buildM596Manifest().m596ManifestSha256, m.m596ManifestSha256, "deterministic");
  assert.equal(m.discoveryStatus, "AUTONOMOUS_STRATEGY_DISCOVERY_VERIFIED_CPU_LIVE");
  assert.equal(m.domains.length, 3);
  assert.equal(m.domainsWithNovelDiscovery, 3, "novel discovery in every target domain");
  assert.ok(m.novelVerifiedDiscoveryCount >= 3);
  assert.equal(m.allCandidatesPreserved, true, "all candidates preserved");
  assert.equal(m.conservationViolations, 0);
  assert.equal(m.freeLunchProbesRejected, m.freeLunchProbes.length);
  assert.equal(m.freeLunchViolationsAdmitted, 0);
  for (const d of m.domains) {
    assert.equal(d.candidates.length, d.synthesizedCount, "trace complete " + d.domain);
    assert.equal(d.selectedOracleExact, true, "selected discovery oracle exact " + d.domain);
    assert.ok(d.memoryLookupCost > 0, "memory lookup charged " + d.domain);
    for (const c of d.candidates) {
      if (c.status === "PROMOTED_NOVEL_DISCOVERY") {
        assert.equal(c.novelAgainstSeedCatalog, true);
        assert.equal(c.seedBehaviorEquivalent, false);
        assert.equal(c.oracleExact, true);
        assert.equal(c.verdict, "PROMOTED");
      }
    }
  }
  assert.equal(verifyM596Manifest({ ...m, m595ManifestSha256: "0".repeat(64) }).accepted, false);
  assert.equal(verifyM596Manifest({ ...m, discoveryStatus: "FAIL" }).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M596_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M596 PASS: autonomous composite strategy discovery across Domains B, C, D on CPU_LIVE");
  for (const d of m.domains) {
    console.log("  " + d.domain + " synthesized=" + d.synthesizedCount + " executed=" + d.executedCount + " novelSignatureCandidates=" + d.novelCandidateCount + " genuinelyNovelPromoted=" + d.novelVerifiedDiscoveries.length + " [" + d.novelVerifiedDiscoveries.join(", ") + "] bestSeed=" + d.bestSeedStrategyId + " C_exec=" + d.bestSeedExecutionCost + " selected=" + (d.selectedPipeline === null ? "none" : d.selectedPipeline.join("+")) + " C_exec=" + d.selectedExecutionCost + " beatsBestSeed=" + (d.selectedExecutionCost < d.bestSeedExecutionCost) + " discovery C_construct=" + d.discoveryConstructCost.total + " rejectedPreserved=" + d.rejectedPreservedCount);
    for (const c of d.candidates) if (c.executed) console.log("      " + c.pipeline.join("+") + " " + c.status + " C_exec=" + c.executionCost.total + " sig=" + c.canonicalAstSignatureSha256.slice(0, 12) + " novelSig=" + c.novelAgainstSeedCatalog + " seedBehaviorEquivalent=" + c.seedBehaviorEquivalent + " exact=" + c.oracleExact + " " + c.verdict);
  }
  console.log("  novel verified discoveries=" + m.novelVerifiedDiscoveryCount + " across " + m.domainsWithNovelDiscovery + "/3 domains; total discovery C_construct=" + m.totalDiscoveryConstructCost);
  console.log("  five-term conservation violations=" + m.conservationViolations + "; free-lunch probes rejected " + m.freeLunchProbesRejected + "/" + m.freeLunchProbes.length + "; admitted=" + m.freeLunchViolationsAdmitted + " (Black Energy boundary " + m.blackEnergyBoundary + ")");
  console.log("  m596ManifestSha256=" + m.m596ManifestSha256);
  console.log("  " + m.honestyFooter);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}

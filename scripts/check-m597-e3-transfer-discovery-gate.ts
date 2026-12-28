/**
 * M597 verification suite: deterministic Pass-1 gate for Material Z E3 transfer and discovery.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { M597_NEW_FILES, buildM597Manifest, runM597TamperCases, verifyM597Manifest } from "../src/lib/material-z-e3/m597-e3-transfer-discovery-gate";

function main(): void {
  const started = Date.now();
  const m = buildM597Manifest();
  const v = verifyM597Manifest(m);
  assert.equal(v.accepted, true, "gate verifies: " + v.rejectionCodes.join(","));
  assert.equal(buildM597Manifest().transferDiscoveryGateSha256, m.transferDiscoveryGateSha256, "deterministic");
  assert.equal(m.verdict, "E3_TRANSFER_AND_DISCOVERY_VERIFIED");
  assert.equal(m.conditionsPassed, m.conditionCount);
  assert.equal(m.endogenousArchitectureImprovementClaimed, false);
  assert.equal(m.sealedAcv2Preserved, true);
  const tamper = runM597TamperCases();
  assert.equal(tamper.length, 10);
  assert.equal(tamper.filter((t) => t.rejected).length, 10, "10/10 tamper cases rejected");

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M597_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  const pct = (x: number): string => (x * 100).toFixed(2) + "%";
  console.log("M597 PASS: deterministic Pass-1 gate for Material Z E3 cross-domain transfer and strategy discovery");
  for (const c of m.conditions) console.log("  " + c.conditionId + " " + c.milestone + " " + (c.passed ? "PASS" : "FAIL") + " - " + c.description);
  for (const t of tamper) console.log("  " + t.caseId + " rejected=" + t.rejected + " - " + t.attack);
  const s = m.summary;
  console.log("  overclaims rejected " + s.overclaimCasesRejected + "/12; core disjoint " + s.corePairsDisjoint + "; OOD disjoint " + s.oodPairsDisjoint);
  console.log("  C_construct cold=" + s.constructCold + " transfer=" + s.constructTransfer + " reduction=" + pct(s.constructReductionTransferVsCold) + " N* " + s.breakEvenNStarCold + " -> " + s.breakEvenNStarTransfer + " (" + s.breakEvenNStarCompression + "x)");
  console.log("  transfer N=1 " + pct(s.singleRunTransferAdvantage) + " " + s.singleRunTransferVerdict + "; N=10 " + pct(s.atN10TransferAdvantage) + " " + s.atN10TransferVerdict);
  console.log("  OOD abstained=" + s.oodTransferAbstained + " wasted-exploration reduction=" + pct(s.oodWastedExplorationReduction));
  console.log("  novel verified discoveries=" + s.novelVerifiedDiscoveryCount + " across " + s.domainsWithNovelDiscovery + "/3 target domains; E3_3 deferred (not claimed)");
  console.log("  VERDICT: " + m.verdict);
  console.log("  transferDiscoveryGateSha256=" + m.transferDiscoveryGateSha256);
  console.log("  " + m.honestyFooter);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}

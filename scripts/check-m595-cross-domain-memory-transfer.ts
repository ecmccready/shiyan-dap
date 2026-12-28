/**
 * M595 verification suite: cross-domain transfer of sealed Material Z structural memory on CPU_LIVE.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { M595_NEW_FILES, buildM595Manifest, verifyM595Manifest, verifySealedMemory } from "../src/lib/material-z-e3/m595-cross-domain-memory-transfer";

function main(): void {
  const started = Date.now();
  const m = buildM595Manifest();
  const v = verifyM595Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal(buildM595Manifest().m595ManifestSha256, m.m595ManifestSha256, "deterministic");
  assert.equal(m.transferStatus, "CROSS_DOMAIN_TRANSFER_VERIFIED_CPU_LIVE");
  assert.equal(verifySealedMemory(m.sourceMemory), true, "sealed source memory verifies");
  assert.equal(m.allTargetsOracleExact, true, "100% oracle exact");
  assert.equal(m.allConstructionBreakdownsConserved, true, "full C_construct charged");
  assert.equal(m.allLookupsCharged, true, "memory lookup charged");
  assert.ok(m.constructReductionTransferVsCold > 0, "transfer reduces C_construct");
  assert.equal(m.transferAggregate.singleRun.verdict, "NOT_PROMOTED", "N=1 honestly NOT_PROMOTED");
  assert.equal(m.transferAggregate.atN10.verdict, "PROMOTED", "N=10 PROMOTED");
  assert.equal(m.ood.transferAbstained, true, "OOD abstains");
  assert.equal(m.ood.transferN10Verdict, "NOT_PROMOTED");
  assert.equal(m.ood.negativePriorsCutWastedExploration, true, "negative priors cut OOD waste");
  for (const c of m.targetConstructions) {
    assert.equal(c.candidates.length, c.catalogCount, "all candidates preserved " + c.domain);
    assert.equal(c.breakdownConserved, true);
  }
  assert.equal(verifyM595Manifest({ ...m, m594ManifestSha256: "0".repeat(64) }).accepted, false);
  assert.equal(verifyM595Manifest({ ...m, transferStatus: "FAIL" }).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M595_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  const pct = (x: number): string => (x * 100).toFixed(2) + "%";
  console.log("M595 PASS: cross-domain transfer of sealed Material Z structural memory (Domain A -> B, C, D + OOD control) on CPU_LIVE");
  console.log("  SOURCE memory priors=" + JSON.stringify(m.sourceMemory.priors) + " classPriors=" + JSON.stringify(m.sourceMemory.classPriors) + " memory=" + m.sourceMemory.memorySha256.slice(0, 12));
  for (const a of m.targetAdvantages) {
    console.log("  " + a.domain + " " + a.mode + " " + a.baselineStrategyId + " -> " + a.successorStrategyId + " C_exec(base)=" + a.cExecBaseline + " C_exec(succ)=" + a.cExecSuccessor + " C_construct=" + a.cConstruct + " explored=" + a.exploredCount + " N*=" + a.breakEvenNStar + " N=1 " + pct(a.singleRun.successorAdvantage) + " " + a.singleRun.verdict + " N=10 " + pct(a.atN10.successorAdvantage) + " " + a.atN10.verdict);
  }
  for (const g of [m.coldAggregate, m.transferAggregate]) {
    console.log("  AGGREGATE " + g.mode + " C_construct=" + g.cConstruct + " C_exec(base)=" + g.cExecBaseline + " C_exec(succ)=" + g.cExecSuccessor + " N*=" + g.breakEvenNStar + " N=1 " + pct(g.singleRun.successorAdvantage) + " " + g.singleRun.verdict + " N=10 " + pct(g.atN10.successorAdvantage) + " " + g.atN10.verdict);
  }
  console.log("  C_construct reduction transfer vs cold=" + pct(m.constructReductionTransferVsCold) + " N* " + m.breakEvenNStarCold + " -> " + m.breakEvenNStarTransfer + " compression=" + m.breakEvenNStarCompression + "x");
  console.log("  OOD abstained=" + m.ood.transferAbstained + " explored " + m.ood.coldExploredCount + " -> " + m.ood.transferExploredCount + " wasted " + m.ood.coldWastedExplorationCost + " -> " + m.ood.transferWastedExplorationCost + " reduction=" + pct(m.ood.wastedExplorationReduction) + " pruned=" + m.ood.prunedByNegativePrior.join(","));
  console.log("  m595ManifestSha256=" + m.m595ManifestSha256);
  console.log("  " + m.honestyFooter);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}

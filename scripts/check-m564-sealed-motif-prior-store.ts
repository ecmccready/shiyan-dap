/**
 * M564 verification suite: sealed motif + negative-prior store with metered lookup cost.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { M564_NEW_FILES, buildM564Manifest, verifyM564Manifest, verifySealedStore } from "../src/lib/multigen-successor/m564-sealed-motif-prior-store";

function main(): void {
  const started = Date.now();
  const m = buildM564Manifest();
  const v = verifyM564Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal(m.taxonomyDisjoint, true);
  assert.equal(verifySealedStore(m.gen1Store), true);
  assert.equal(verifySealedStore(m.gen2Store), true);
  assert.equal(m.gen1Store.scope, "GEN1_STORE");
  assert.equal(m.gen2Store.scope, "GEN2_STORE");
  for (const r of [...m.gen1ColdStart, ...m.gen2ColdStart, ...m.gen2Guided]) {
    assert.equal(r.incumbentOracleExact && r.selectedOracleExact, true, "oracle exact " + r.familyId);
    const b = r.constructionBreakdown;
    assert.equal(b.synthesis + b.exploration + b.oracleChecks + b.ledgerLookup, r.constructionCost.total, "construction cost conservation " + r.familyId);
    assert.equal(b.hiddenOverhead, 0);
    if (r.mode === "COLD_START") assert.equal(b.ledgerLookup, 0);
    else assert.ok(b.ledgerLookup > 0, "guided lookup charged " + r.familyId);
  }
  for (const a of [...m.gen1Advantage, ...m.gen2GuidedAdvantage]) assert.equal(a.oracleExact, true, "advantage oracle exact " + a.familyId);
  assert.equal(buildM564Manifest().m564ManifestSha256, m.m564ManifestSha256);
  assert.equal(verifyM564Manifest({ ...m, storesVerified: false }).accepted, false);
  assert.equal(verifyM564Manifest({ ...m, honesty: { ...m.honesty, customerSavingsStatus: "MEASURED" } }).accepted, false);
  const tampered = { ...m.gen2Store, recordCount: m.gen2Store.recordCount + 1 };
  assert.equal(verifySealedStore(tampered), false, "store tamper rejected");

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of [...M564_NEW_FILES, "src/lib/multigen-successor/m563-disjoint-workload-taxonomy.ts", "scripts/check-m563-disjoint-workload-taxonomy.ts"]) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M564 PASS: sealed motif + negative-prior store with metered lookup cost");
  for (const r of m.gen1ColdStart) console.log("  GEN1 " + r.familyId + " " + r.incumbentStrategy + " -> " + r.selectedStrategy + " C_construct=" + r.constructionCost.total + " explored=" + r.exploredCount + "/" + r.catalogCount);
  const g1 = m.gen1Aggregate;
  console.log("  GEN1 aggregate C_construct=" + g1.cConstruct + " C_exec " + g1.cExecBaseline + " -> " + g1.cExecSuccessor + " N*=" + g1.breakEvenNStar + " N=1 adv=" + g1.singleRun.successorAdvantage + " " + g1.singleRun.verdict + " N=10 adv=" + g1.atN10.successorAdvantage + " " + g1.atN10.verdict);
  for (const r of m.gen2Guided) console.log("  GEN2 guided " + r.familyId + " " + r.incumbentStrategy + " -> " + r.selectedStrategy + " C_construct=" + r.constructionCost.total + " lookup=" + r.constructionBreakdown.ledgerLookup + " explored=" + r.exploredCount + "/" + r.catalogCount + " retained=" + r.baselineRetained);
  console.log("  GEN2 cold arm C_construct=" + m.gen2ColdArm.cConstruct + " hits=" + m.gen2ColdArm.verifiedHits + "/4 explored=" + m.gen2ColdArm.exploredCandidates);
  console.log("  GEN2 guided arm C_construct=" + m.gen2GuidedArm.cConstruct + " lookup=" + m.gen2GuidedArm.ledgerLookup + " hits=" + m.gen2GuidedArm.verifiedHits + "/4 explored=" + m.gen2GuidedArm.exploredCandidates);
  const g2 = m.gen2GuidedAggregate;
  console.log("  GEN2 guided aggregate C_construct=" + g2.cConstruct + " C_exec " + g2.cExecBaseline + " -> " + g2.cExecSuccessor + " N*=" + g2.breakEvenNStar + " N=1 adv=" + g2.singleRun.successorAdvantage + " " + g2.singleRun.verdict + " N=10 adv=" + g2.atN10.successorAdvantage + " " + g2.atN10.verdict);
  for (const p of m.gen2Store.motifPriors) console.log("  motif " + p.motif + " wins=" + p.wins + " losses=" + p.losses);
  for (const n of m.gen2Store.negativePriors) console.log("  negative " + n.generation + " " + n.familyId + " " + n.strategyId + " " + n.reason);
  for (const n of m.gen2Store.nonWins) console.log("  non-win " + n.generation + " " + n.familyId + " retained=" + n.retainedStrategy);
  for (const l of m.lookupMetering) console.log("  lookup " + l.scope + " records=" + l.recordsRead + " cost=" + l.lookupCost.total + " verified=" + l.verified);
  console.log("  gen1Store=" + m.gen1Store.storeSha256 + " gen2Store=" + m.gen2Store.storeSha256);
  console.log("  m564ManifestSha256=" + m.m564ManifestSha256);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}

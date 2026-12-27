/**
 * M570 verification suite: construction-cost decay curve and break-even N* compression.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM570ConstructionCostDecayCurveManifest,
  verifyM570ConstructionCostDecayCurveManifest,
  DECAY_HORIZONS,
} from "../src/lib/multigen-successor/m570-construction-cost-decay-curve";
import { buildM568MultigenSealedLedgerManifest } from "../src/lib/multigen-successor/m568-multigen-sealed-ledger";

const FILES = [
  "src/lib/multigen-successor/m570-construction-cost-decay-curve.ts",
  "scripts/check-m570-construction-cost-decay-curve.ts",
];

function main(): void {
  const started = Date.now();
  const m = buildM570ConstructionCostDecayCurveManifest();
  const v = verifyM570ConstructionCostDecayCurveManifest(m);
  assert.equal(v.accepted, true, "verification: " + v.rejectionCodes.join(","));
  assert.equal(m.verdict, "DECAY_CURVE_VERIFIED");
  assert.deepEqual([...m.horizons], [1, 5, 10, 50]);
  assert.deepEqual([...DECAY_HORIZONS], [1, 5, 10, 50]);
  assert.deepEqual(m.generations.map((g) => g.generation), ["GEN_1_SEED", "GEN_2_UNSEEN", "GEN_3_COMPOSITIONAL"]);
  const source = buildM568MultigenSealedLedgerManifest();
  assert.equal(m.sourceManifestSha256, source.m568MultigenSealedLedgerManifestSha256);
  assert.equal(m.generations[0].coldStart.constructionCostTotal, source.gen1Cold.constructionCost.total);
  assert.equal(m.generations[1].guidedArms.length, 1);
  assert.equal(m.generations[2].guidedArms.length, 2);
  assert.equal(m.generations[0].guidedArms.length, 0);

  for (const g of m.generations) {
    for (const row of [g.coldStart, ...g.guidedArms]) {
      assert.equal(row.horizons.length, 4);
      assert.equal(row.allOutputsOracleExact, true);
      for (const h of row.horizons) {
        assert.equal(h.constructionAndLookupCostIncluded, true);
        assert.equal(h.verdict, h.successorAdvantage > 0 ? "PROMOTED" : "NOT_PROMOTED");
        assert.ok(Math.abs(h.netCost - (row.constructionCostTotal / h.horizonRuns + row.successorExecutionCostTotal)) < 1e-6);
      }
      for (let i = 1; i < row.horizons.length; i++) {
        assert.ok(row.horizons[i].successorAdvantage >= row.horizons[i - 1].successorAdvantage, "advantage monotone in N");
      }
      assert.equal(row.horizons[0].verdict, row.singleRunVerdict);
      if (row.breakEvenRunCount !== null) {
        for (const h of row.horizons) {
          if (h.horizonRuns < row.breakEvenRunCount) assert.equal(h.verdict, "NOT_PROMOTED", "below N* not promoted");
        }
      }
    }
  }
  for (const g of m.generations.filter((x) => x.guidedArms.length > 0)) {
    assert.ok(g.bestGuidedConstructionCostTotal !== null && g.bestGuidedConstructionCostTotal < g.coldStart.constructionCostTotal);
    assert.ok(g.constructionCostDecayVsColdStart !== null && g.constructionCostDecayVsColdStart > 0);
    assert.ok(g.breakEvenCompressionRuns !== null && g.breakEvenCompressionRuns > 0);
    for (const a of g.guidedArms) assert.ok(a.lookupCostTotal > 0, "lookup charged");
  }
  assert.equal(m.guidedConstructionCheaperInEveryUnseenGeneration, true);
  assert.equal(m.guidedBreakEvenCompressedInEveryUnseenGeneration, true);
  assert.equal(m.oodNonWinPreserved, true);
  assert.equal(m.oodControl.singleRunVerdict, "NOT_PROMOTED");
  assert.equal(m.oodControl.breakEvenRunCount, null);
  for (const h of m.oodControl.horizons) assert.equal(h.verdict, "NOT_PROMOTED", "OOD never promoted");

  assert.equal(
    verifyM570ConstructionCostDecayCurveManifest({ ...m, oodNonWinPreserved: false }).accepted,
    false,
    "tampered decay manifest rejected",
  );
  assert.equal(buildM570ConstructionCostDecayCurveManifest().m570ConstructionCostDecayCurveManifestSha256, m.m570ConstructionCostDecayCurveManifestSha256);
  assert.equal(m.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(m.honesty.physicalBoardStatus, "needs real board");

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
    new RegExp("r" + "oe|misdiag" + "nos|global" + "-snapshot|/" + "global/", "i"),
  ];
  for (const rel of FILES) {
    const t = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(t), false, "banned pattern " + re + " in " + rel);
    for (const other of ["m56" + "3", "m56" + "4", "m56" + "5", "m56" + "6", "m56" + "7"]) {
      assert.equal(new RegExp("from\\s+[\"'][^\"']*" + other).test(t), false, "parallel pass import " + other);
    }
  }

  const elapsed = Date.now() - started;
  assert.ok(elapsed < 10000, "check exceeded 10s: " + elapsed);
  console.log("M570 PASS: construction-cost decay curve");
  console.log("  manifestSha256=" + m.m570ConstructionCostDecayCurveManifestSha256 + " verdict=" + m.verdict);
  for (const g of m.generations) {
    for (const r of [g.coldStart, ...g.guidedArms]) {
      console.log(
        "  " + r.generation + " " + r.arm + " C_construct=" + r.constructionCostTotal + " lookup=" + r.lookupCostTotal +
          " ratioVsCold=" + r.constructionCostRatioVsColdStart + " N*=" + String(r.breakEvenRunCount) + " " +
          r.horizons.map((h) => "N" + h.horizonRuns + "=" + h.successorAdvantage + "/" + h.verdict).join(" "),
      );
    }
    console.log("    decayVsCold=" + String(g.constructionCostDecayVsColdStart) + " N*compression=" + String(g.breakEvenCompressionRuns));
  }
  console.log("  OOD C_construct=" + m.oodControl.constructionCostTotal + " N*=" + String(m.oodControl.breakEvenRunCount) + " " + m.oodControl.singleRunVerdict);
  console.log("  elapsedMs=" + elapsed);
}

main();

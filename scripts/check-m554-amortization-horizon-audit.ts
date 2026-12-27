/**
 * M554 verification suite: amortization horizon audit.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM554AmortizationHorizonAuditManifest,
  verifyM554AmortizationHorizonAuditManifest,
  AMORTIZATION_HORIZONS,
} from "../src/lib/successor-machine-proof/m554-amortization-horizon-audit";

const FILES = [
  "src/lib/successor-machine-proof/m554-amortization-horizon-audit.ts",
  "scripts/check-m554-amortization-horizon-audit.ts",
];

function main(): void {
  const started = Date.now();
  const m = buildM554AmortizationHorizonAuditManifest();
  const v = verifyM554AmortizationHorizonAuditManifest(m);
  assert.equal(v.accepted, true, v.rejectionCodes.join(","));
  assert.deepEqual([...m.horizons], [...AMORTIZATION_HORIZONS]);
  assert.equal(m.classes.length, 4);
  const inspect = (label: string, row: typeof m.aggregate): void => {
    assert.deepEqual(row.horizons.map((h) => h.horizonRuns), [1, 5, 10, 50], label);
    for (const h of row.horizons) {
      assert.equal(h.constructionCostIncluded, true);
      assert.equal(h.verdict, h.successorAdvantage > 0 ? "PROMOTED" : "NOT_PROMOTED", label + " N=" + h.horizonRuns);
    }
    if (row.breakEvenRunCount !== null) {
      for (const h of row.horizons) {
        if (h.horizonRuns < row.breakEvenRunCount) assert.equal(h.verdict, "NOT_PROMOTED", label + " before break-even");
        else assert.equal(h.verdict, "PROMOTED", label + " at or after break-even");
      }
      if (row.breakEvenRunCount > 1) assert.equal(row.singleRunVerdict, "NOT_PROMOTED", label + " single run");
    }
  };
  inspect("aggregate", m.aggregate);
  for (const c of m.classes) inspect(c.classId, c);
  assert.equal(m.aggregate.singleRunVerdict, "NOT_PROMOTED", "single run honestly not promoted when construction dominates");
  assert.ok(m.aggregate.breakEvenRunCount !== null && m.aggregate.breakEvenRunCount > 1);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  for (const rel of FILES) {
    const t = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(t), false, "banned pattern " + re + " in " + rel);
  }
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 10000, "slow " + elapsed);
  console.log("M554 PASS: amortization horizon audit");
  console.log("  aggregate N*=" + m.aggregate.breakEvenRunCount + " singleRun=" + m.aggregate.singleRunVerdict);
  for (const h of m.aggregate.horizons) console.log("  aggregate N=" + h.horizonRuns + " adv=" + h.successorAdvantage + " " + h.verdict + " netCost=" + h.netCost);
  for (const c of m.classes) {
    console.log("  " + c.classId + " N*=" + c.breakEvenRunCount + " savings=" + c.perRunSavings + " construct=" + c.constructionCost);
    for (const h of c.horizons) console.log("    N=" + h.horizonRuns + " adv=" + h.successorAdvantage + " " + h.verdict);
  }
  console.log("  manifestSha256=" + m.m554AmortizationHorizonAuditManifestSha256);
  console.log("  elapsedMs=" + elapsed);
}
main();

/**
 * M469 verification suite: Canonical Five-Term Value Accounting Engine.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  AETHEL_ASSET_NEW_FILES_M469,
  buildM469FiveTermValueManifest,
  buildM469FiveTermValueManifestUncached,
  verifyM469FiveTermValueManifest,
} from "../src/lib/aethel-asset/m469-five-term-value";

const ROOT = process.cwd();

function run(): void {
  const m1 = buildM469FiveTermValueManifest();
  const m2 = buildM469FiveTermValueManifestUncached();

  assert.equal(m1.classCount, 4);
  assert.equal(m1.classSummaries.length, 4);
  assert.equal(m1.allTermsStrictlyPositive, true, "all five terms must be strictly positive");
  assert.equal(m1.allConservationInvariantsHold, true, "sum(5 terms) must equal totalDenominatorCost");
  assert.equal(m1.allFormulaIdentitiesHold, true, "Value formula identity must hold");
  assert.equal(m1.allExactnessVerifiedOnCpuLive, true, "all rows must be CPU_LIVE exactness verified");
  assert.equal(m1.m469FiveTermValueManifestSha256, m2.m469FiveTermValueManifestSha256, "deterministic across runs");

  const ok = verifyM469FiveTermValueManifest(m1);
  assert.equal(ok.accepted, true, "valid manifest must be accepted");

  // Forged conservation probe
  const badDen = {
    ...m1.classSummaries[0].structured.denominator,
    compute: m1.classSummaries[0].structured.denominator.compute + 0.5,
  };
  const forgedConservation = verifyM469FiveTermValueManifest({
    ...m1,
    classSummaries: [
      { ...m1.classSummaries[0], structured: { ...m1.classSummaries[0].structured, denominator: badDen } },
      ...m1.classSummaries.slice(1),
    ],
  });
  assert.equal(forgedConservation.accepted, false, "forged denominator conservation must be rejected");

  // Banned-term scan
  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y" + "\\b"),
    new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
    new RegExp("<" + "an" + "y" + ">"),
  ];
  for (const rel of AETHEL_ASSET_NEW_FILES_M469) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) {
      assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
    }
  }

  console.log("M469 PASS:");
  for (const c of m1.classSummaries) {
    console.log(
      "  " +
        c.classId +
        ": baselineValue=" +
        c.baseline.value.toFixed(4) +
        " structuredValue=" +
        c.structured.value.toFixed(4) +
        " lift=" +
        c.valueLiftRatio.toFixed(4) +
        "x dominant=" +
        c.dominantStructuredTerm,
    );
  }
  console.log("  Mean Value lift: " + m1.meanValueLiftRatio.toFixed(4) + "x");
  console.log("  Manifest SHA-256: " + m1.m469FiveTermValueManifestSha256);
}

run();

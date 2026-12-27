/**
 * M581 verification suite: multiscale virtual medium bottleneck propagation, dominant-term shifts recorded, stress-transfer bound.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M581_NEW_FILES,
  buildM581Manifest,
  buildM581ManifestUncached,
  verifyM581Manifest,
} from "../src/lib/material-z/m581-multiscale-virtual-medium-propagation";

function main(): void {
  const started = Date.now();
  const m = buildM581ManifestUncached();
  const v = verifyM581Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal(m.propagationStatus, "MULTISCALE_MEDIUM_PROPAGATION_VERIFIED");
  assert.equal(m.upstreamVerified, true);
  assert.equal(m.classCount, 4);
  assert.equal(m.allScaleTotalsConserved, true);
  assert.equal(m.allSharesNormalized, true);
  assert.equal(m.allTransfersWithinBound, true);
  assert.equal(m.referenceEnvelopesDimensionless, true);
  assert.equal(m.dominantTermInvariantClassCount + m.dominantTermShiftClassCount, 4);
  assert.equal(m.liveHardwareMeasured, false);
  assert.equal(m.canOverrideCpuGate, false);
  assert.equal(buildM581Manifest().m581ManifestSha256, m.m581ManifestSha256);
  assert.equal(verifyM581Manifest({ ...m, liveHardwareMeasured: true }).accepted, false);
  assert.equal(verifyM581Manifest(null).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M581_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
    assert.equal(/r[o]e/i.test(text), false, "substring r-o-e in " + rel);
  }

  console.log("M581 PASS: multiscale virtual medium propagation " + m.propagationStatus + " (SIMULATION_ONLY Profile B)");
  for (const r of m.records) console.log("  " + r.classId + " path=" + r.dominantTermPath.join(">") + " invariant=" + r.dominantTermInvariantAcrossScales + " shifts=" + (r.dominantTermShifts.join(",") || "none") + " maxAdjacentL1=" + r.maxAdjacentL1Transfer + " cellToGlobalL1=" + r.cellToGlobalL1Transfer + " envelopes=" + r.envelopes.map((e) => e.envelopeId + ":" + e.dominantTerm + ":match=" + e.dominantMatchesCpuLiveCalibrated).join(","));
  console.log("  dominant-term invariant classes " + m.dominantTermInvariantClassCount + "/4; shifts recorded " + m.dominantTermShiftsRecorded.join(","));
  console.log("  stress-transfer bound " + m.stressTransferBound + " (theoretical max " + m.stressTransferTheoreticalMax + "); envelope dominant matches " + m.envelopeDominantInvariantCount + "/" + m.envelopeComparisonCount);
  console.log("  m581ManifestSha256=" + m.m581ManifestSha256);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}

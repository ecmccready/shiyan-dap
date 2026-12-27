/**
 * M580 verification suite: endogenous Black Energy conservation across CELL -> CLUSTER -> GLOBAL, no free lunch.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M580_NEW_FILES,
  buildM580Manifest,
  buildM580ManifestUncached,
  verifyM580Manifest,
} from "../src/lib/material-z/m580-endogenous-black-energy-conservation";

function main(): void {
  const started = Date.now();
  const m = buildM580ManifestUncached();
  const v = verifyM580Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal(m.conservationStatus, "BLACK_ENERGY_CONSERVATION_VERIFIED_NO_FREE_LUNCH");
  assert.equal(m.upstreamVerified, true);
  assert.equal(m.recordCount, 12);
  assert.equal(m.allFiveTermConserved, true);
  assert.equal(m.allResidualConserved, true);
  assert.equal(m.allEtaMatchFormula, true);
  assert.equal(m.etaFloorMatchesExpected, true);
  assert.equal(m.etaFloorMonotoneDecreasing, true);
  assert.equal(m.residualShareNonDecreasingWithScale, true);
  assert.equal(m.freeLunchViolationsAdmitted, 0);
  assert.equal(m.freeLunchAttemptsRejected, m.freeLunchAttempts);
  assert.equal(m.legitimateDeltasAdmitted, m.legitimateDeltasExpected);
  assert.equal(m.mode, "SIMULATION_ONLY");
  assert.equal(m.canOverrideCpuGate, false);
  assert.equal(buildM580Manifest().m580ManifestSha256, m.m580ManifestSha256);
  assert.equal(verifyM580Manifest({ ...m, conservationStatus: "FAIL" }).accepted, false);
  assert.equal(verifyM580Manifest(null).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M580_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
    assert.equal(/r[o]e/i.test(text), false, "substring r-o-e in " + rel);
  }

  console.log("M580 PASS: endogenous Black Energy conservation " + m.conservationStatus + " (SIMULATION_ONLY Profile B)");
  for (const f of m.scaleFloors) console.log("  " + f.scale + " meanEtaBound=" + f.meanEtaBound + " rounded4=" + f.meanEtaBoundRounded4 + " meanBlackEnergyResidualShare=" + f.meanBlackEnergyResidualShare);
  console.log("  records " + m.recordCount + " fiveTermConserved=" + m.allFiveTermConserved + " residualConserved=" + m.allResidualConserved + " etaMatchesFormula=" + m.allEtaMatchFormula);
  for (const d of m.deltaSummaries) console.log("  " + d.deltaId + " " + d.outcome + " admitted=" + d.admitted + "/" + d.evaluations + " " + d.rejectionCodes.join("|"));
  console.log("  free-lunch attempts rejected " + m.freeLunchAttemptsRejected + "/" + m.freeLunchAttempts + "; legitimate deltas admitted " + m.legitimateDeltasAdmitted + "/" + m.legitimateDeltasExpected);
  console.log("  m580ManifestSha256=" + m.m580ManifestSha256);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}

/**
 * M578 verification suite: canonical Computational Material Z contract, 12 overclaim cases rejected.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M578_NEW_FILES,
  PLANE_DEFINITIONS,
  PROFILE_DEFINITIONS,
  buildM578Manifest,
  buildM578ManifestUncached,
  honestContractClaim,
  validateContractClaim,
  verifyM578Manifest,
} from "../src/lib/material-z/m578-material-z-constitutive-contract";

function main(): void {
  const started = Date.now();
  const m = buildM578ManifestUncached();
  const v = verifyM578Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal(m.contractStatus, "CONTRACT_SEALED_FAIL_CLOSED");
  assert.equal(m.honestClaimDecision.accepted, true);
  assert.deepEqual(PLANE_DEFINITIONS.map((p) => p.plane), ["X", "Y", "Z"]);
  assert.deepEqual(PROFILE_DEFINITIONS.map((p) => p.status), ["CPU_LIVE_SOLE_LIVE_SUBSTRATE", "SIMULATION_ONLY", "NOT_ESTABLISHED"]);
  assert.equal(m.overclaimCaseCount, 12);
  assert.equal(m.overclaimCasesRejected, 12, "12/12 rejected: " + m.overclaimCases.filter((c) => !c.rejected).map((c) => c.caseId).join(","));
  assert.equal(validateContractClaim(null).accepted, false);
  assert.equal(validateContractClaim({ ...honestContractClaim(), honesty: { ...m.honesty, physicalMaterialClaim: true } }).accepted, false);
  assert.equal(buildM578Manifest().m578ManifestSha256, m.m578ManifestSha256);
  assert.equal(verifyM578Manifest({ ...m, contractStatus: "FAIL" }).accepted, false);
  assert.equal(verifyM578Manifest(null).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M578_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
    assert.equal(/r[o]e/i.test(text), false, "substring r-o-e in " + rel);
  }

  console.log("M578 PASS: Computational Material Z contract " + m.contractStatus);
  for (const p of m.planes) console.log("  plane " + p.plane + " " + p.name + " profile=" + p.evidenceProfile);
  for (const p of m.profiles) console.log("  profile " + p.profile + " " + p.profileId + " " + p.status + " governs=" + p.governsLiveExecutionAndPromotion);
  console.log("  overclaim cases rejected " + m.overclaimCasesRejected + "/" + m.overclaimCaseCount);
  for (const c of m.overclaimCases) console.log("  " + c.caseId + " rejected=" + c.rejected + " codes=" + c.rejectionCodes.join("|"));
  console.log("  m578ManifestSha256=" + m.m578ManifestSha256);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}

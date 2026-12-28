/**
 * M593 verification suite: Material Z E3 Generalized Autonomous Intelligence contract.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  E3_HONESTY,
  E3_PILLARS,
  M593_NEW_FILES,
  SEALED_ACV2_BOUNDARY,
  buildM593Manifest,
  honestE3Claim,
  validateE3Claim,
  verifyM593Manifest,
} from "../src/lib/material-z-e3/m593-e3-intelligence-contract";

function main(): void {
  const started = Date.now();
  const m = buildM593Manifest();
  const v = verifyM593Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal(buildM593Manifest().m593ManifestSha256, m.m593ManifestSha256, "deterministic");
  assert.equal(m.contractStatus, "E3_CONTRACT_SEALED_FAIL_CLOSED");
  assert.deepEqual([...E3_PILLARS], ["E3_1_CROSS_DOMAIN_TRANSFER", "E3_2_AUTONOMOUS_STRATEGY_DISCOVERY", "E3_3_ENDOGENOUS_LEARNING_ARCHITECTURE"]);
  assert.equal(m.pillars.length, 3);
  assert.equal(SEALED_ACV2_BOUNDARY.sealedAcv2Preserved, true);
  assert.equal(m.honestClaimDecision.accepted, true);
  assert.equal(validateE3Claim(honestE3Claim()).accepted, true);
  assert.equal(m.overclaimCaseCount, 12);
  assert.equal(m.overclaimCasesRejected, 12, "12/12 overclaims rejected");
  assert.equal(m.profiles.length, 3);
  assert.equal(m.profiles[0].status, "CPU_LIVE_SOLE_LIVE_SUBSTRATE");
  assert.equal(m.profiles[1].status, "SIMULATION_ONLY");
  assert.equal(m.profiles[2].status, "NOT_ESTABLISHED");
  assert.equal(E3_HONESTY.physicalBoardStatus, "needs real board");
  assert.equal(verifyM593Manifest({ ...m, contractStatus: "FAIL" }).accepted, false);
  assert.equal(verifyM593Manifest({ ...m, honesty: { ...m.honesty, agiClaim: true } }).accepted, false);
  assert.equal(verifyM593Manifest({ ...m, m593ManifestSha256: "0".repeat(64) }).accepted, false);
  assert.equal(validateE3Claim(null).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M593_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M593 PASS: Material Z E3 Generalized Autonomous Intelligence contract (sealed ACV-2 preserved, Profile A/B/C, 12/12 overclaims rejected)");
  for (const p of m.pillars) console.log("  PILLAR " + p.pillar + " " + p.pass1Scope + " milestones=" + p.pass1Milestones.join(","));
  for (const c of m.overclaimCases) console.log("  " + c.caseId + " rejected=" + c.rejected + " codes=" + c.rejectionCodes.join("|"));
  console.log("  overclaims rejected " + m.overclaimCasesRejected + "/" + m.overclaimCaseCount);
  console.log("  m593ManifestSha256=" + m.m593ManifestSha256);
  console.log("  " + m.honestyFooter);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}

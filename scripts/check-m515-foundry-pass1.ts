/**
 * M515 verification suite: Fail-Closed Pass 1 Foundry Mathematical & Honesty Gate.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  VIRTUAL_SILICON_FOUNDRY_NEW_FILES_M515,
  buildM515Pass1GateManifest,
  buildM515Pass1GateManifestUncached,
  verifyM515Pass1GateManifest,
} from "../src/lib/virtual-silicon-foundry/m515-pass1-gate";

const ROOT = process.cwd();

function run(): void {
  const m1 = buildM515Pass1GateManifest();
  const m2 = buildM515Pass1GateManifestUncached();
  assert.equal(m1.m515Pass1GateManifestSha256, m2.m515Pass1GateManifestSha256, "deterministic");
  for (const c of m1.invariantChecks) assert.equal(c.passed, true, "invariant " + c.checkId + ": " + c.description);
  assert.equal(m1.invariantChecksPassed, m1.invariantCheckCount);
  assert.ok(m1.adversarialProbeCount >= 12, "at least 12 adversarial probes");
  for (const p of m1.adversarialProbes) assert.equal(p.rejected, true, "probe rejected " + p.probeId + ": " + p.description);
  assert.equal(m1.adversarialProbesRejected, m1.adversarialProbeCount);
  assert.equal(m1.allAdversarialProbesRejected, true);
  assert.equal(m1.gateStatus, "PASS_FAIL_CLOSED");
  assert.equal(m1.honesty.physicalBoardStatus, "needs real board");

  const ok = verifyM515Pass1GateManifest(m1);
  assert.equal(ok.accepted, true, "valid gate manifest accepted: " + ok.rejectionCodes.join(","));
  assert.equal(verifyM515Pass1GateManifest({ ...m1, gateStatus: "FAIL" }).accepted, false, "failed gate status rejected");
  assert.equal(
    verifyM515Pass1GateManifest({ ...m1, allAdversarialProbesRejected: false }).accepted,
    false,
    "probe acceptance flag rejected",
  );
  assert.equal(
    verifyM515Pass1GateManifest({ ...m1, m515Pass1GateManifestSha256: "0".repeat(64) }).accepted,
    false,
    "digest tamper rejected",
  );

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y" + "\\b"),
    new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
    new RegExp("<" + "an" + "y" + ">"),
  ];
  const protectedRe = new RegExp("/r" + "oe|misdia" + "gnos|global-" + "snapshot|\\/glo" + "bal\\/", "i");
  for (const rel of VIRTUAL_SILICON_FOUNDRY_NEW_FILES_M515) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
    assert.equal(protectedRe.test(rel), false, "protected path " + rel);
  }

  console.log("M515 PASS:");
  console.log("  gateStatus=" + m1.gateStatus + " invariants " + m1.invariantChecksPassed + "/" + m1.invariantCheckCount);
  console.log("  adversarial probes rejected " + m1.adversarialProbesRejected + "/" + m1.adversarialProbeCount);
  for (const p of m1.adversarialProbes) console.log("  " + p.probeId + " " + p.target + " rejected=" + p.rejected + " codes=" + p.rejectionCodes.join("|"));
  console.log("  Gate SHA-256: " + m1.m515Pass1GateManifestSha256);
  console.log("  sources: " + JSON.stringify(m1.sourceManifests));
}

run();

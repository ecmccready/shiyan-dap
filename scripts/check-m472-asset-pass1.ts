/**
 * M472 verification suite: Fail-Closed Pass 1 Asset Consolidation Integrity & Zero-Drift Gate.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { AETHEL_ASSET_NEW_FILES_M468 } from "../src/lib/aethel-asset/m468-core-protocol";
import { AETHEL_ASSET_NEW_FILES_M469 } from "../src/lib/aethel-asset/m469-five-term-value";
import { AETHEL_ASSET_NEW_FILES_M470 } from "../src/lib/aethel-asset/m470-consolidated-playbook";
import { AETHEL_ASSET_NEW_FILES_M471 } from "../src/lib/aethel-asset/m471-licensing-spec";
import {
  AETHEL_ASSET_NEW_FILES_M472,
  buildM472AssetPass1GateManifest,
  buildM472AssetPass1GateManifestUncached,
  verifyM472AssetPass1GateManifest,
} from "../src/lib/aethel-asset/m472-pass1-gate";

const ROOT = process.cwd();

async function run(): Promise<void> {
  const m1 = await buildM472AssetPass1GateManifest();
  const m2 = await buildM472AssetPass1GateManifestUncached();

  assert.equal(m1.gateVerdict, "PASS_1_ASSET_GATE_PASSED_FAIL_CLOSED", "Pass 1 gate must pass fail-closed");
  assert.equal(m1.allChecksPassed, true);
  assert.equal(m1.passedCheckCount, m1.totalCheckCount);
  assert.equal(m1.allTamperProbesRejectedFailClosed, true, "100% of tamper/overclaim probes must be rejected");
  assert.equal(m1.tamperProbesRejectedCount, 10);
  assert.equal(m1.tamperProbeCount, 10);
  assert.equal(m1.m472AssetPass1GateManifestSha256, m2.m472AssetPass1GateManifestSha256, "deterministic across runs");

  const ok = await verifyM472AssetPass1GateManifest(m1);
  assert.equal(ok.accepted, true, "valid gate manifest must be accepted");

  const forgedGate = await verifyM472AssetPass1GateManifest({
    ...m1,
    gateVerdict: "PASS_1_ASSET_GATE_FAILED",
  });
  assert.equal(forgedGate.accepted, false, "forged gate verdict must be rejected");

  const allPass1Files = [
    ...AETHEL_ASSET_NEW_FILES_M468,
    ...AETHEL_ASSET_NEW_FILES_M469,
    ...AETHEL_ASSET_NEW_FILES_M470,
    ...AETHEL_ASSET_NEW_FILES_M471,
    ...AETHEL_ASSET_NEW_FILES_M472,
  ];
  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y" + "\\b"),
    new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
    new RegExp("<" + "an" + "y" + ">"),
  ];
  for (const rel of allPass1Files) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) {
      assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
    }
  }

  console.log("M472 PASS:");
  console.log("  Gate Verdict: " + m1.gateVerdict);
  console.log("  Checks: " + m1.passedCheckCount + "/" + m1.totalCheckCount + " passed");
  console.log("  Adversarial probes rejected fail-closed: " + m1.tamperProbesRejectedCount + "/" + m1.tamperProbeCount);
  console.log("  Pass 1 Gate Manifest SHA-256: " + m1.m472AssetPass1GateManifestSha256);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});

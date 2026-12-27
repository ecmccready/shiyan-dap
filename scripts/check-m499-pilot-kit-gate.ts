/**
 * M499 verification suite: Fail-Closed Pilot Kit Tamper & Overclaim Gate.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  PRODUCTION_LAUNCH_NEW_FILES_M499,
  buildM499PilotKitGateManifest,
  buildM499PilotKitGateManifestUncached,
  verifyM499PilotKitGateManifest,
} from "../src/lib/production-launch/m499-pilot-kit-gate";

const ROOT = process.cwd();

function run(): void {
  const m1 = buildM499PilotKitGateManifest();
  const m2 = buildM499PilotKitGateManifestUncached();
  assert.equal(m1.pilotKitGateManifestSha256, m2.pilotKitGateManifestSha256, "deterministic");
  assert.ok(m1.adversarialProbeCount >= 12, "at least 12 adversarial probes");
  assert.equal(m1.adversarialRejectedCount, m1.adversarialProbeCount, "100% fail-closed rejection");
  assert.equal(m1.allAdversarialProbesRejectedFailClosed, true);
  assert.equal(m1.allControlsAccepted, true);
  assert.equal(m1.gateVerdict, "PILOT_KIT_GATE_PASSED_FAIL_CLOSED");
  assert.equal(verifyM499PilotKitGateManifest(m1).accepted, true);
  assert.equal(verifyM499PilotKitGateManifest({ ...m1, gateVerdict: "PILOT_KIT_GATE_FAILED" }).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y" + "\\b"),
    new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
    new RegExp("<" + "an" + "y" + ">"),
  ];
  for (const rel of PRODUCTION_LAUNCH_NEW_FILES_M499) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M499 PASS: pilot kit tamper & overclaim gate");
  console.log("  adversarialRejected=" + m1.adversarialRejectedCount + "/" + m1.adversarialProbeCount);
  console.log("  controlsAccepted=" + m1.controlAcceptedCount + "/" + m1.controlProbes.length);
  console.log("  pilotKitGateManifestSha256=" + m1.pilotKitGateManifestSha256);
}

run();

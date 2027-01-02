/**
 * M720 One-Path & Calibration Reuse Guard:
 *  - Verifies m711-engine.ts is byte-identical (M711 A/A calibration reused).
 *  - Verifies BOTH compare-m720-dev.ts and run-m720-heldout.ts import and call runM720UnifiedDecision.
 *  - Verifies symmetric waitForQuiet options in M720_SYMMETRIC_PROBE_OPTIONS.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { M720_SYMMETRIC_PROBE_OPTIONS, verifyM720ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m720-decision-core";

const cal = verifyM720ReusedCalibration();
assert.equal(cal.passed, true, "Calibration must pass");
assert.equal(M720_SYMMETRIC_PROBE_OPTIONS.firstTrialWaitForQuiet, false);
assert.equal(M720_SYMMETRIC_PROBE_OPTIONS.secondTrialWaitForQuiet, false);

const root = process.cwd();
for (const rel of ["scripts/compare-m720-dev.ts", "scripts/run-m720-heldout.ts"]) {
  const src = readFileSync(path.join(root, rel), "utf8");
  assert.ok(src.includes("runM720UnifiedDecision"), rel + " must call runM720UnifiedDecision");
}
console.log("RESULT: M720 ONE-PATH & CALIBRATION CHECKS PASS (engine sha " + cal.engineSha256.slice(0, 12) + ")");

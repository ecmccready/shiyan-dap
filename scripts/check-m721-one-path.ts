/**
 * M721 One-Path & Calibration Reuse Guard:
 *  - Verifies m711-engine.ts is byte-identical (M711 A/A calibration reused).
 *  - Verifies BOTH compare-m721-dev.ts and run-m721-heldout.ts import and call runM721UnifiedDecision.
 *  - Verifies symmetric waitForQuiet options in M721_SYMMETRIC_PROBE_OPTIONS.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { M721_SYMMETRIC_PROBE_OPTIONS, verifyM721ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m721-decision-core";

const cal = verifyM721ReusedCalibration();
assert.equal(cal.passed, true, "Calibration must pass");
assert.equal(M721_SYMMETRIC_PROBE_OPTIONS.firstTrialWaitForQuiet, false);
assert.equal(M721_SYMMETRIC_PROBE_OPTIONS.secondTrialWaitForQuiet, false);

const root = process.cwd();
for (const rel of ["scripts/compare-m721-dev.ts", "scripts/run-m721-heldout.ts"]) {
  const src = readFileSync(path.join(root, rel), "utf8");
  assert.ok(src.includes("runM721UnifiedDecision"), rel + " must call runM721UnifiedDecision");
}
console.log("RESULT: M721 ONE-PATH & CALIBRATION CHECKS PASS (engine sha " + cal.engineSha256.slice(0, 12) + ")");

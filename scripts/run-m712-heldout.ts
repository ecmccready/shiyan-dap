/**
 * M712 Held-Out Runner (Pre-Registered Protocol v2.1, Reused Byte-Identical M711 Engine).
 * Hard-enforces in code:
 *  1. Byte-identical m711-engine.ts SHA-256 & reused M711 A/A calibration receipt SHA-256 (<=5% overall & SHIYAN).
 *  2. Fresh-seed dev freeze gate (docs/m712-dev-comparison.json freezeGate.passed === true).
 * Refuses to draw or run any held-out seed if either gate fails.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { verifyM712ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m712-decision-core";

function main(): void {
  const cal = verifyM712ReusedCalibration();
  if (!cal.passed) {
    throw new Error("M712_CALIBRATION_GATE_FAILED: reused M711 calibration did not pass");
  }
  const devPath = path.join(process.cwd(), "docs/m712-dev-comparison.json");
  const dev = JSON.parse(readFileSync(devPath, "utf8")) as {
    freezeGate: { passed: boolean; v21N100Wins: number; beatsM706AsIntended: boolean; regressionWithinBound: boolean };
  };
  if (!dev.freezeGate.passed) {
    throw new Error("M712_FREEZE_GATE_FAILED: refusing to run held-out benchmark (" + JSON.stringify(dev.freezeGate) + ")");
  }
  console.log("M712 freeze gate passed; ready for sealed held-out run.");
}

main();

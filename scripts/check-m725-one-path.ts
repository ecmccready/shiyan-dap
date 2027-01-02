/**
 * M725 One-Path & Engine Integrity Guard:
 *  - Verifies m711-engine.ts and m722-engine.ts are 100% byte-identical.
 *  - Verifies BOTH compare-m725-dev.ts and run-m725-heldout.ts call runM725UnifiedDecision + measureM722InterleavedPairs + measureM722Aa.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { verifyM721ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m721-decision-core";
import { verifyM724ReusedM722Calibration } from "../src/lib/optimization-intelligence-plane/m724-levers";

const m711Cal = verifyM721ReusedCalibration();
assert.equal(m711Cal.passed, true, "m711-engine.ts must remain untouched");
const m722Cal = verifyM724ReusedM722Calibration();
assert.equal(m722Cal.passed, true, "m722-engine.ts must remain untouched");

const root = process.cwd();
for (const rel of ["scripts/compare-m725-dev.ts", "scripts/run-m725-heldout.ts"]) {
  const src = readFileSync(path.join(root, rel), "utf8");
  assert.ok(src.includes("runM725UnifiedDecision"), rel + " must call runM725UnifiedDecision");
  assert.ok(src.includes("measureM722InterleavedPairs"), rel + " must call measureM722InterleavedPairs");
  assert.ok(src.includes("measureM722Aa"), rel + " must call measureM722Aa");
}
console.log(
  "RESULT: M725 ONE-PATH & ENGINE INTEGRITY CHECKS PASS (m711=" +
    m711Cal.engineSha256.slice(0, 12) +
    ", m722=" +
    m722Cal.m722EngineSha256.slice(0, 12) +
    ")",
);

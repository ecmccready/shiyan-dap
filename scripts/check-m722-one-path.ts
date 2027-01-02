/**
 * M722 One-Path & Engine Integrity Guard:
 *  - Verifies m711-engine.ts is 100% byte-identical.
 *  - Verifies BOTH compare-m722-dev.ts and run-m722-heldout.ts call runM721UnifiedDecision + measureM722InterleavedPairs + measureM722Aa.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { verifyM721ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m721-decision-core";

const m711Cal = verifyM721ReusedCalibration();
assert.equal(m711Cal.passed, true, "m711-engine.ts must remain untouched");

const root = process.cwd();
for (const rel of ["scripts/compare-m722-dev.ts", "scripts/run-m722-heldout.ts"]) {
  const src = readFileSync(path.join(root, rel), "utf8");
  assert.ok(src.includes("runM721UnifiedDecision"), rel + " must call runM721UnifiedDecision");
  assert.ok(src.includes("measureM722InterleavedPairs"), rel + " must call measureM722InterleavedPairs");
  assert.ok(src.includes("measureM722Aa"), rel + " must call measureM722Aa");
}
console.log("RESULT: M722 ONE-PATH & ENGINE INTEGRITY CHECKS PASS (m711 sha " + m711Cal.engineSha256.slice(0, 12) + ")");

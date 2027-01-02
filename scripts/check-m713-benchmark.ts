/**
 * M713 CI Benchmark & Receipt Integrity Gate.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM713ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m713-decision-core";
import { loadM713VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m713-experience-store";

function verifyReceipt(relPath: string): Record<string, unknown> {
  const full = path.join(process.cwd(), relPath);
  assert.ok(existsSync(full), "Missing receipt: " + relPath);
  const raw = JSON.parse(readFileSync(full, "utf8")) as Record<string, unknown>;
  const { receiptSha256, ...body } = raw;
  assert.equal(sha256Canonical(body), receiptSha256, "SHA-256 mismatch in " + relPath);
  return raw;
}

const cal = verifyM713ReusedCalibration();
assert.equal(cal.passed, true);
const exp = loadM713VerifiedExperience();
assert.equal(exp.extraBilledBuildCostMs, 0);
verifyReceipt("src/lib/optimization-intelligence-plane/receipts/m713-protocol.json");
const dev = verifyReceipt("src/lib/optimization-intelligence-plane/receipts/m713-dev-comparison.json");
const heldoutPath = "src/lib/optimization-intelligence-plane/receipts/m713-sealed-heldout.json";
if (existsSync(path.join(process.cwd(), heldoutPath))) {
  verifyReceipt(heldoutPath);
  console.log("PASS [m713-sealed-heldout.json SHA-256 verified]");
}
const repeatPath = "src/lib/optimization-intelligence-plane/receipts/m713-sealed-heldout-repeat.json";
if (existsSync(path.join(process.cwd(), repeatPath))) {
  verifyReceipt(repeatPath);
  console.log("PASS [m713-sealed-heldout-repeat.json SHA-256 verified]");
}
console.log("M713 BENCHMARK CHECK: ALL PASSED (dev freezeGatePassed=" + String(dev.freezeGatePassed) + ")");

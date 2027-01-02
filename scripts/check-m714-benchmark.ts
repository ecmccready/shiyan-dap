/**
 * M714 CI Benchmark & Receipt Integrity Gate.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM714ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m714-decision-core";
import { loadM714VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m714-experience-store";

function verifyReceipt(relPath: string): Record<string, unknown> {
  const full = path.join(process.cwd(), relPath);
  assert.ok(existsSync(full), "Missing receipt: " + relPath);
  const raw = JSON.parse(readFileSync(full, "utf8")) as Record<string, unknown>;
  const { receiptSha256, ...body } = raw;
  assert.equal(sha256Canonical(body), receiptSha256, "SHA-256 mismatch in " + relPath);
  return raw;
}

const cal = verifyM714ReusedCalibration();
assert.equal(cal.passed, true);
const exp = loadM714VerifiedExperience();
assert.equal(exp.extraBilledArchiveCostMs, 0);
verifyReceipt("src/lib/optimization-intelligence-plane/receipts/m714-experience-receipt.json");
const dev = verifyReceipt("src/lib/optimization-intelligence-plane/receipts/m714-dev-comparison.json");
const protoPath = "src/lib/optimization-intelligence-plane/receipts/m714-protocol.json";
if (existsSync(path.join(process.cwd(), protoPath))) {
  verifyReceipt(protoPath);
  console.log("PASS [m714-protocol.json SHA-256 verified]");
}
const heldoutPath = "src/lib/optimization-intelligence-plane/receipts/m714-sealed-heldout.json";
if (existsSync(path.join(process.cwd(), heldoutPath))) {
  verifyReceipt(heldoutPath);
  console.log("PASS [m714-sealed-heldout.json SHA-256 verified]");
}
const repeatPath = "src/lib/optimization-intelligence-plane/receipts/m714-sealed-heldout-repeat.json";
if (existsSync(path.join(process.cwd(), repeatPath))) {
  verifyReceipt(repeatPath);
  console.log("PASS [m714-sealed-heldout-repeat.json SHA-256 verified]");
}
console.log("M714 BENCHMARK CHECK: ALL PASSED (dev freezeGatePassed=" + String(dev.freezeGatePassed) + ")");

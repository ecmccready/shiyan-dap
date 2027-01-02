/**
 * M716 CI Benchmark & Receipt Integrity Gate.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM716ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m716-decision-core";
import { loadM716VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m716-experience-store";
import {
  M716_DEV_RECEIPT_REL_PATH,
  M716_EXPERIENCE_RECEIPT_REL_PATH,
  M716_HELDOUT_RECEIPT_REL_PATH,
  M716_HELDOUT_REPEAT_RECEIPT_REL_PATH,
  M716_PROTOCOL_REL_PATH,
} from "../src/lib/optimization-intelligence-plane/m716-protocol";

function verifyReceipt(relPath: string): Record<string, unknown> {
  const full = path.join(process.cwd(), relPath);
  assert.ok(existsSync(full), "Missing receipt: " + relPath);
  const raw = JSON.parse(readFileSync(full, "utf8")) as Record<string, unknown>;
  const { receiptSha256, ...body } = raw;
  assert.equal(sha256Canonical(body), receiptSha256, "SHA-256 mismatch in " + relPath);
  return raw;
}

const cal = verifyM716ReusedCalibration();
assert.equal(cal.passed, true);
const exp = loadM716VerifiedExperience();
assert.equal(exp.extraBilledArchiveCostMs, 0);
assert.ok(exp.discardedVariants.length >= 8);
assert.equal(exp.losoValidation.folds, 8);
verifyReceipt(M716_EXPERIENCE_RECEIPT_REL_PATH);
const dev = verifyReceipt(M716_DEV_RECEIPT_REL_PATH);
if (existsSync(path.join(process.cwd(), M716_PROTOCOL_REL_PATH))) {
  verifyReceipt(M716_PROTOCOL_REL_PATH);
  console.log("PASS [m716-protocol.json SHA-256 verified]");
}
if (existsSync(path.join(process.cwd(), M716_HELDOUT_RECEIPT_REL_PATH))) {
  verifyReceipt(M716_HELDOUT_RECEIPT_REL_PATH);
  console.log("PASS [m716-sealed-heldout.json SHA-256 verified]");
}
if (existsSync(path.join(process.cwd(), M716_HELDOUT_REPEAT_RECEIPT_REL_PATH))) {
  verifyReceipt(M716_HELDOUT_REPEAT_RECEIPT_REL_PATH);
  console.log("PASS [m716-sealed-heldout-repeat.json SHA-256 verified]");
}
console.log("M716 BENCHMARK CHECK: ALL PASSED (dev freezeGatePassed=" + String(dev.freezeGatePassed) + ")");

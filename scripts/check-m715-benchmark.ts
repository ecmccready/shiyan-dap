/**
 * M715 CI Benchmark & Receipt Integrity Gate.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM715ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m715-decision-core";
import { loadM715VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m715-experience-store";
import {
  M715_DEV_RECEIPT_REL_PATH,
  M715_EXPERIENCE_RECEIPT_REL_PATH,
  M715_HELDOUT_RECEIPT_REL_PATH,
  M715_HELDOUT_REPEAT_RECEIPT_REL_PATH,
  M715_PROTOCOL_REL_PATH,
} from "../src/lib/optimization-intelligence-plane/m715-protocol";

function verifyReceipt(relPath: string): Record<string, unknown> {
  const full = path.join(process.cwd(), relPath);
  assert.ok(existsSync(full), "Missing receipt: " + relPath);
  const raw = JSON.parse(readFileSync(full, "utf8")) as Record<string, unknown>;
  const { receiptSha256, ...body } = raw;
  assert.equal(sha256Canonical(body), receiptSha256, "SHA-256 mismatch in " + relPath);
  return raw;
}

const cal = verifyM715ReusedCalibration();
assert.equal(cal.passed, true);
const exp = loadM715VerifiedExperience();
assert.equal(exp.extraBilledArchiveCostMs, 0);
assert.ok(exp.discardedVariants.length >= 6);
verifyReceipt(M715_EXPERIENCE_RECEIPT_REL_PATH);
const dev = verifyReceipt(M715_DEV_RECEIPT_REL_PATH);
if (existsSync(path.join(process.cwd(), M715_PROTOCOL_REL_PATH))) {
  verifyReceipt(M715_PROTOCOL_REL_PATH);
  console.log("PASS [m715-protocol.json SHA-256 verified]");
}
if (existsSync(path.join(process.cwd(), M715_HELDOUT_RECEIPT_REL_PATH))) {
  verifyReceipt(M715_HELDOUT_RECEIPT_REL_PATH);
  console.log("PASS [m715-sealed-heldout.json SHA-256 verified]");
}
if (existsSync(path.join(process.cwd(), M715_HELDOUT_REPEAT_RECEIPT_REL_PATH))) {
  verifyReceipt(M715_HELDOUT_REPEAT_RECEIPT_REL_PATH);
  console.log("PASS [m715-sealed-heldout-repeat.json SHA-256 verified]");
}
console.log("M715 BENCHMARK CHECK: ALL PASSED (dev freezeGatePassed=" + String(dev.freezeGatePassed) + ")");

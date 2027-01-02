/**
 * CI benchmark verification for M717 (Billed Prebuilt Specialist Artifacts + Decide-Before-Compile).
 * Verifies calibration reuse (byte-identical m711-engine.ts), experience & prebuilt manifest integrity,
 * dev comparison receipt (including computed identicalSharedBaseline), frozen protocol, and sealed held-out receipts.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM717ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m717-decision-core";
import { loadM717VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m717-experience-store";
import {
  M717_DEV_RECEIPT_REL_PATH,
  M717_EXPERIENCE_RECEIPT_REL_PATH,
  M717_HELDOUT_RECEIPT_REL_PATH,
  M717_HELDOUT_REPEAT_RECEIPT_REL_PATH,
  M717_PREBUILT_BILLING,
  M717_PROTOCOL_REL_PATH,
} from "../src/lib/optimization-intelligence-plane/m717-protocol";

function verifyReceipt(relPath: string): Record<string, unknown> {
  const full = path.join(process.cwd(), relPath);
  assert.ok(existsSync(full), "Missing receipt: " + relPath);
  const raw = JSON.parse(readFileSync(full, "utf8")) as Record<string, unknown>;
  const { receiptSha256, ...body } = raw;
  assert.equal(sha256Canonical(body), receiptSha256, "SHA-256 mismatch in " + relPath);
  return raw;
}

const cal = verifyM717ReusedCalibration();
assert.equal(cal.passed, true);
const exp = loadM717VerifiedExperience();
assert.equal(exp.extraBilledArchiveCostMs, 0);
assert.ok(exp.discardedVariants.length >= 8);
assert.equal(exp.losoValidation.folds, 8);
assert.equal(exp.prebuiltManifest.amortizationWorkloadsPerClass, M717_PREBUILT_BILLING.amortizationWorkloadsPerClass);
for (const cls of ["small_gemm", "medium_gemm", "fused"] as const) {
  const entry = exp.prebuiltManifest.byClass[cls];
  assert.ok(entry && entry.binarySha256.length === 64 && entry.buildMs > 0, "Invalid prebuilt entry for " + cls);
}
verifyReceipt(M717_EXPERIENCE_RECEIPT_REL_PATH);

const dev = verifyReceipt(M717_DEV_RECEIPT_REL_PATH) as {
  freezeGatePassed: boolean;
  gateChecks: { identicalSharedBaseline: boolean; baselineMismatchCount: number };
};
assert.equal(dev.gateChecks.identicalSharedBaseline, true, "Dev shared baseline check failed");
assert.equal(dev.gateChecks.baselineMismatchCount, 0, "Dev baseline mismatch count non-zero");

if (existsSync(path.join(process.cwd(), M717_PROTOCOL_REL_PATH))) {
  verifyReceipt(M717_PROTOCOL_REL_PATH);
  console.log("PASS [m717-protocol.json SHA-256 verified]");
}
if (existsSync(path.join(process.cwd(), M717_HELDOUT_RECEIPT_REL_PATH))) {
  verifyReceipt(M717_HELDOUT_RECEIPT_REL_PATH);
  console.log("PASS [m717-sealed-heldout.json SHA-256 verified]");
}
if (existsSync(path.join(process.cwd(), M717_HELDOUT_REPEAT_RECEIPT_REL_PATH))) {
  verifyReceipt(M717_HELDOUT_REPEAT_RECEIPT_REL_PATH);
  console.log("PASS [m717-sealed-heldout-repeat.json SHA-256 verified]");
}
{
  const rp = path.join(process.cwd(), "src/lib/optimization-intelligence-plane/receipts/m717-dev-gate-reevaluation.json");
  if (existsSync(rp)) {
    const re = verifyReceipt("src/lib/optimization-intelligence-plane/receipts/m717-dev-gate-reevaluation.json") as { sourceReceiptSha256: string };
    assert.equal(re.sourceReceiptSha256, (dev as unknown as { receiptSha256: string }).receiptSha256, "Re-evaluation source mismatch");
    console.log("PASS [m717-dev-gate-reevaluation.json SHA-256 verified]");
  }
}
console.log("M717 BENCHMARK CHECK: ALL PASSED (dev freezeGatePassed=" + String(dev.freezeGatePassed) + ")");

/**
 * CI benchmark verification for M718 (Confirmatory M717 Replication + Medium-GEMM Cheap Probe + Reduced Build Cost).
 * Verifies:
 *  - Part A pre-registration and both sealed replication receipts SHA-256
 *  - Byte-identical m711-engine.ts & M711 A/A calibration reuse
 *  - M718 experience receipt & prebuilt manifest integrity
 *  - M718 freeze-gate unit test (regression test for M717 comparator bug)
 *  - Dev comparison receipt SHA-256 and row-direct gate recomputation
 *  - Frozen protocol & sealed held-out receipts (if present)
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM718ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m718-decision-core";
import { loadM718VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m718-experience-store";
import { evaluateM718FreezeGate, type M718GateWorkloadRecord } from "../src/lib/optimization-intelligence-plane/m718-gate";
import {
  M718_DEV_RECEIPT_REL_PATH,
  M718_EXPERIENCE_RECEIPT_REL_PATH,
  M718_HELDOUT_RECEIPT_REL_PATH,
  M718_HELDOUT_REPEAT_RECEIPT_REL_PATH,
  M718_PART_A_PREREG_REL_PATH,
  M718_PART_A_SEED1_REL_PATH,
  M718_PART_A_SEED2_REL_PATH,
  M718_PREBUILT_BILLING,
  M718_PROTOCOL_REL_PATH,
} from "../src/lib/optimization-intelligence-plane/m718-protocol";

function verifyReceipt(relPath: string): Record<string, unknown> {
  const full = path.join(process.cwd(), relPath);
  assert.ok(existsSync(full), "Missing receipt: " + relPath);
  const raw = JSON.parse(readFileSync(full, "utf8")) as Record<string, unknown>;
  const { receiptSha256, ...body } = raw;
  assert.equal(sha256Canonical(body), receiptSha256, "SHA-256 mismatch in " + relPath);
  return raw;
}

// 1. Part A receipts
verifyReceipt(M718_PART_A_PREREG_REL_PATH);
verifyReceipt(M718_PART_A_SEED1_REL_PATH);
verifyReceipt(M718_PART_A_SEED2_REL_PATH);
console.log("PASS [Part A M717 confirmatory replication preregistration & 2 sealed receipts verified]");

// 2. Calibration reuse
const cal = verifyM718ReusedCalibration();
assert.equal(cal.passed, true);

// 3. Experience receipt
const exp = loadM718VerifiedExperience();
assert.equal(exp.extraBilledArchiveCostMs, 0);
assert.equal(exp.fusedOracleVerified, true);
assert.equal(exp.losoValidation.folds, 8);
assert.equal(exp.prebuiltManifest.amortizationWorkloadsPerClass, M718_PREBUILT_BILLING.amortizationWorkloadsPerClass);
for (const cls of ["small_gemm", "medium_gemm", "fused"] as const) {
  const entry = exp.prebuiltManifest.byClass[cls];
  assert.ok(entry && entry.binarySha256.length === 64 && entry.buildMs > 0, "Invalid prebuilt entry for " + cls);
}
verifyReceipt(M718_EXPERIENCE_RECEIPT_REL_PATH);

// 4. Freeze-gate unit test (regression test for M717 comparator bug)
execFileSync("npx", ["tsx", path.join(process.cwd(), "scripts/test-m718-gate.ts")], { stdio: "inherit" });

// 5. Dev comparison receipt + row-direct gate check
const dev = verifyReceipt(M718_DEV_RECEIPT_REL_PATH) as {
  freezeGatePassed: boolean;
  strategies: string[];
  gateChecks: { identicalSharedBaseline: boolean; baselineMismatchCount: number };
  workloads: M718GateWorkloadRecord[];
};
assert.equal(dev.gateChecks.identicalSharedBaseline, true, "Dev shared baseline check failed");
assert.equal(dev.gateChecks.baselineMismatchCount, 0, "Dev baseline mismatch count non-zero");
const recheck = evaluateM718FreezeGate({
  workloads: dev.workloads,
  expectedStrategies: dev.strategies,
  calibrationPassed: cal.passed,
});
assert.equal(recheck.freezeGatePassed, dev.freezeGatePassed, "Row-direct gate recomputation mismatch");

if (existsSync(path.join(process.cwd(), M718_PROTOCOL_REL_PATH))) {
  verifyReceipt(M718_PROTOCOL_REL_PATH);
  console.log("PASS [m718-protocol.json SHA-256 verified]");
}
if (existsSync(path.join(process.cwd(), M718_HELDOUT_RECEIPT_REL_PATH))) {
  verifyReceipt(M718_HELDOUT_RECEIPT_REL_PATH);
  console.log("PASS [m718-sealed-heldout.json SHA-256 verified]");
}
if (existsSync(path.join(process.cwd(), M718_HELDOUT_REPEAT_RECEIPT_REL_PATH))) {
  verifyReceipt(M718_HELDOUT_REPEAT_RECEIPT_REL_PATH);
  console.log("PASS [m718-sealed-heldout-repeat.json SHA-256 verified]");
}
console.log("M718 BENCHMARK CHECK: ALL PASSED (dev freezeGatePassed=" + String(dev.freezeGatePassed) + ")");

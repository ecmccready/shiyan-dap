/**
 * CI benchmark verification for M721 (Robust Probe + Empirical-Bayes Full-Build Frontier Win):
 *  - Byte-identical m711-engine.ts & M711 A/A calibration reuse
 *  - M721 gate & EB probe unit tests + one-path check
 *  - M721 experience receipt & 8-fold LOSO + adversarial validation integrity
 *  - Dev comparison receipt(s) SHA-256 and row-direct FULL-BUILD gate recomputation
 *  - Frozen protocol & sealed held-out / repeat / confirmatory replication receipts (if present)
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM721ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m721-decision-core";
import { loadM721VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m721-experience-store";
import { evaluateM721FreezeGate, type M721GateWorkloadRecord } from "../src/lib/optimization-intelligence-plane/m721-gate";
import {
  isM721SeedDisallowed,
  M721_BILLING,
  M721_DEV_RECEIPT_REL_PATH,
  M721_EXPERIENCE_RECEIPT_REL_PATH,
  M721_HELDOUT_RECEIPT_REL_PATH,
  M721_HELDOUT_REPEAT_RECEIPT_REL_PATH,
  M721_PROTOCOL_REL_PATH,
  M721_REPLICATION_PREREG_REL_PATH,
  M721_REPLICATION_SEED1_REL_PATH,
  M721_REPLICATION_SEED2_REL_PATH,
} from "../src/lib/optimization-intelligence-plane/m721-protocol";

function verifyReceipt(relPath: string, shaField = "receiptSha256"): Record<string, unknown> {
  const full = path.join(process.cwd(), relPath);
  assert.ok(existsSync(full), "Missing receipt: " + relPath);
  const raw = JSON.parse(readFileSync(full, "utf8")) as Record<string, unknown>;
  const expected = raw[shaField];
  const body = { ...raw };
  delete body[shaField];
  assert.equal(sha256Canonical(body), expected, "SHA-256 mismatch in " + relPath);
  return raw;
}

// 1. Calibration reuse
const cal = verifyM721ReusedCalibration();
assert.equal(cal.passed, true, "Calibration reuse failed");

// 2. Unit tests & one-path check
execFileSync("npx", ["tsx", "scripts/test-m721-gate.ts"], { stdio: "pipe" });
execFileSync("npx", ["tsx", "scripts/check-m721-one-path.ts"], { stdio: "pipe" });
console.log("PASS [M721 calibration reuse, unit tests, one-path guard]");

// 3. Experience receipt
verifyReceipt(M721_EXPERIENCE_RECEIPT_REL_PATH);
const exp = loadM721VerifiedExperience();
assert.ok(exp.losoCandidates.length > 0, "Expected LOSO candidates");
assert.ok(exp.losoCandidates.some((c) => c.selected), "Expected selected LOSO config");
assert.equal(exp.prebuiltManifest.amortizationWorkloadsPerClass, M721_BILLING.amortizationWorkloadsPerClass);
console.log("PASS [M721 experience receipt verified; basePairs=" + exp.selectedConfig.baseProbePairs + " retryPairs=" + exp.selectedConfig.retryProbePairs + "]");

// 4. Dev comparison receipt(s)
const dev = verifyReceipt(M721_DEV_RECEIPT_REL_PATH) as unknown as {
  strategies: string[];
  workloads: M721GateWorkloadRecord[];
  freezeGatePassed: boolean;
};
const recheck = evaluateM721FreezeGate({
  workloads: dev.workloads,
  expectedStrategies: dev.strategies,
  calibrationPassed: cal.passed,
});
assert.equal(recheck.freezeGatePassed, dev.freezeGatePassed, "Row-direct dev gate mismatch on attempt 1");
console.log("PASS [M721 dev comparison attempt 1 verified; freezeGatePassed=" + dev.freezeGatePassed + "]");

for (let att = 2; att <= 5; att++) {
  const rel = "src/lib/optimization-intelligence-plane/receipts/m721-dev-comparison-attempt-" + att + ".json";
  if (existsSync(path.join(process.cwd(), rel))) {
    const d = verifyReceipt(rel) as unknown as { strategies: string[]; workloads: M721GateWorkloadRecord[]; freezeGatePassed: boolean };
    const rc = evaluateM721FreezeGate({ workloads: d.workloads, expectedStrategies: d.strategies, calibrationPassed: cal.passed });
    assert.equal(rc.freezeGatePassed, d.freezeGatePassed, "Row-direct dev gate mismatch on attempt " + att);
    console.log("PASS [M721 dev comparison attempt " + att + " verified; freezeGatePassed=" + d.freezeGatePassed + "]");
  }
}

// 5. Frozen protocol & sealed held-out / repeat / replication receipts (if present)
if (existsSync(path.join(process.cwd(), M721_PROTOCOL_REL_PATH))) {
  const proto = verifyReceipt(M721_PROTOCOL_REL_PATH, "protocolSha256") as { billing: { primaryBilling: string }; protocolSha256: string };
  assert.equal(proto.billing.primaryBilling, "FULL_BUILD", "Primary billing must be FULL_BUILD");
  console.log("PASS [M721 frozen protocol verified; primaryBilling=FULL_BUILD]");

  const seenSeeds = new Set<number>();
  for (const rel of [
    M721_HELDOUT_RECEIPT_REL_PATH,
    M721_HELDOUT_REPEAT_RECEIPT_REL_PATH,
    M721_REPLICATION_SEED1_REL_PATH,
    M721_REPLICATION_SEED2_REL_PATH,
  ]) {
    if (existsSync(path.join(process.cwd(), rel))) {
      const r = verifyReceipt(rel) as { seed: number; protocolSha256: string; summary: { v21Wins100: number; amortizedV21Wins100: number; verdict: string } };
      assert.equal(r.protocolSha256, proto.protocolSha256, "Protocol sha mismatch in " + rel);
      assert.equal(isM721SeedDisallowed(r.seed), false, "Disallowed seed in " + rel);
      assert.equal(seenSeeds.has(r.seed), false, "Duplicate sealed seed " + r.seed);
      seenSeeds.add(r.seed);
      console.log("PASS [" + rel + " seed=" + r.seed + " full=" + r.summary.v21Wins100 + "/4 amort=" + r.summary.amortizedV21Wins100 + "/4 " + r.summary.verdict + "]");
    }
  }
  if (existsSync(path.join(process.cwd(), M721_REPLICATION_PREREG_REL_PATH))) {
    verifyReceipt(M721_REPLICATION_PREREG_REL_PATH);
    console.log("PASS [M721 replication preregistration verified]");
  }
}

console.log("RESULT: M721 BENCHMARK & RECEIPT VERIFICATION PASS");

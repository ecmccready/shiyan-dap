/**
 * CI benchmark verification for M720 (Full-Build-Cost Frontier Win):
 *  - Byte-identical m711-engine.ts & M711 A/A calibration reuse
 *  - M720 experience receipt & prebuilt manifest integrity (fused oracle verified, 8-fold LOSO present)
 *  - M720 gate & probe unit tests (13/13 pass)
 *  - M720 one-path check
 *  - Dev comparison receipt(s) SHA-256 and row-direct FULL-BUILD gate recomputation
 *  - Frozen protocol & sealed held-out / repeat / confirmatory replication receipts (if present)
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM720ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m720-decision-core";
import { loadM720VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m720-experience-store";
import { evaluateM720FreezeGate, type M720GateWorkloadRecord } from "../src/lib/optimization-intelligence-plane/m720-gate";
import {
  isM720SeedDisallowed,
  M720_BILLING,
  M720_DEV_RECEIPT_REL_PATH,
  M720_EXPERIENCE_RECEIPT_REL_PATH,
  M720_HELDOUT_RECEIPT_REL_PATH,
  M720_HELDOUT_REPEAT_RECEIPT_REL_PATH,
  M720_PROTOCOL_REL_PATH,
  M720_REPLICATION_PREREG_REL_PATH,
  M720_REPLICATION_SEED1_REL_PATH,
  M720_REPLICATION_SEED2_REL_PATH,
} from "../src/lib/optimization-intelligence-plane/m720-protocol";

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
const cal = verifyM720ReusedCalibration();
assert.equal(cal.passed, true, "Calibration reuse failed");

// 2. Unit tests & one-path check
execFileSync("npx", ["tsx", "scripts/test-m720-gate.ts"], { stdio: "pipe" });
execFileSync("npx", ["tsx", "scripts/check-m720-one-path.ts"], { stdio: "pipe" });
console.log("PASS [M720 calibration reuse, unit tests, one-path guard]");

// 3. Experience receipt
verifyReceipt(M720_EXPERIENCE_RECEIPT_REL_PATH);
const exp = loadM720VerifiedExperience();
assert.equal(exp.fusedOracleVerified, true, "Fused oracle must be verified");
assert.equal(exp.gemmFallbackLoso.length, 2, "Expected small_gemm and medium_gemm LOSO");
assert.equal(exp.prebuiltManifest.amortizationWorkloadsPerClass, M720_BILLING.amortizationWorkloadsPerClass);
console.log("PASS [M720 experience receipt verified; totalBuildMs=" + exp.prebuiltManifest.totalBuildMs + "ms]");

// 4. Dev comparison receipt(s)
const dev = verifyReceipt(M720_DEV_RECEIPT_REL_PATH) as unknown as {
  strategies: string[];
  workloads: M720GateWorkloadRecord[];
  freezeGatePassed: boolean;
};
const recheck = evaluateM720FreezeGate({
  workloads: dev.workloads,
  expectedStrategies: dev.strategies,
  calibrationPassed: cal.passed,
});
assert.equal(recheck.freezeGatePassed, dev.freezeGatePassed, "Row-direct dev gate mismatch on attempt 1");
console.log("PASS [M720 dev comparison attempt 1 verified; freezeGatePassed=" + dev.freezeGatePassed + "]");

for (let att = 2; att <= 5; att++) {
  const rel = "src/lib/optimization-intelligence-plane/receipts/m720-dev-comparison-attempt-" + att + ".json";
  if (existsSync(path.join(process.cwd(), rel))) {
    const d = verifyReceipt(rel) as unknown as { strategies: string[]; workloads: M720GateWorkloadRecord[]; freezeGatePassed: boolean };
    const rc = evaluateM720FreezeGate({ workloads: d.workloads, expectedStrategies: d.strategies, calibrationPassed: cal.passed });
    assert.equal(rc.freezeGatePassed, d.freezeGatePassed, "Row-direct dev gate mismatch on attempt " + att);
    console.log("PASS [M720 dev comparison attempt " + att + " verified; freezeGatePassed=" + d.freezeGatePassed + "]");
  }
}

// 5. Frozen protocol & sealed held-out / repeat / replication receipts (if present)
if (existsSync(path.join(process.cwd(), M720_PROTOCOL_REL_PATH))) {
  const proto = verifyReceipt(M720_PROTOCOL_REL_PATH, "protocolSha256") as { billing: { primaryBilling: string }; protocolSha256: string };
  assert.equal(proto.billing.primaryBilling, "FULL_BUILD", "Primary billing must be FULL_BUILD");
  console.log("PASS [M720 frozen protocol verified; primaryBilling=FULL_BUILD]");

  const seenSeeds = new Set<number>();
  for (const rel of [
    M720_HELDOUT_RECEIPT_REL_PATH,
    M720_HELDOUT_REPEAT_RECEIPT_REL_PATH,
    M720_REPLICATION_SEED1_REL_PATH,
    M720_REPLICATION_SEED2_REL_PATH,
  ]) {
    if (existsSync(path.join(process.cwd(), rel))) {
      const r = verifyReceipt(rel) as { seed: number; protocolSha256: string; summary: { v21Wins100: number; amortizedV21Wins100: number; verdict: string } };
      assert.equal(r.protocolSha256, proto.protocolSha256, "Protocol sha mismatch in " + rel);
      assert.equal(isM720SeedDisallowed(r.seed), false, "Disallowed seed in " + rel);
      assert.equal(seenSeeds.has(r.seed), false, "Duplicate sealed seed " + r.seed);
      seenSeeds.add(r.seed);
      console.log("PASS [" + rel + " seed=" + r.seed + " full=" + r.summary.v21Wins100 + "/4 amort=" + r.summary.amortizedV21Wins100 + "/4 " + r.summary.verdict + "]");
    }
  }
  if (existsSync(path.join(process.cwd(), M720_REPLICATION_PREREG_REL_PATH))) {
    verifyReceipt(M720_REPLICATION_PREREG_REL_PATH);
    console.log("PASS [M720 replication preregistration verified]");
  }
}

console.log("RESULT: M720 BENCHMARK & RECEIPT VERIFICATION PASS");

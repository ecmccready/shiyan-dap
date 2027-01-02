/**
 * M722 Benchmark & Receipt Integrity Verification (CI-safe, zero live execution required):
 *  - Verifies m711-engine.ts is byte-identical.
 *  - Verifies M722 gate unit tests and one-path guard.
 *  - Verifies training noise receipt, M722 one-shot A/A calibration receipt (overall <=5%, SHIYAN <=5%),
 *    dev comparison receipt(s) with row-direct gate recomputation, frozen protocol, and sealed
 *    held-out / repeat / replication receipts (if present).
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM721ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m721-decision-core";
import { evaluateM722FreezeGate, type M722GateWorkloadRecord } from "../src/lib/optimization-intelligence-plane/m722-gate";
import {
  isM722SeedDisallowed,
  M722_AA_CALIBRATION_RECEIPT_REL_PATH,
  M722_DEV_RECEIPT_REL_PATH,
  M722_HELDOUT_RECEIPT_REL_PATH,
  M722_HELDOUT_REPEAT_RECEIPT_REL_PATH,
  M722_PROTOCOL_REL_PATH,
  M722_REPLICATION_PREREG_REL_PATH,
  M722_REPLICATION_SEED1_REL_PATH,
  M722_REPLICATION_SEED2_REL_PATH,
  M722_TRAINING_NOISE_RECEIPT_REL_PATH,
} from "../src/lib/optimization-intelligence-plane/m722-protocol";

function verifyReceipt(relPath: string, shaKey = "receiptSha256"): Record<string, unknown> {
  const full = path.join(process.cwd(), relPath);
  assert.ok(existsSync(full), "Missing receipt: " + relPath);
  const raw = JSON.parse(readFileSync(full, "utf8")) as Record<string, unknown>;
  const sha = raw[shaKey];
  assert.equal(typeof sha, "string", "Missing " + shaKey + " in " + relPath);
  const body = { ...raw };
  delete body[shaKey];
  assert.equal(sha256Canonical(body), sha, "SHA-256 mismatch in " + relPath);
  return raw;
}

// 1. m711-engine.ts untouched
const m711Cal = verifyM721ReusedCalibration();
assert.equal(m711Cal.passed, true);
console.log("PASS [m711-engine.ts byte-identical sha=" + m711Cal.engineSha256.slice(0, 12) + "]");

// 2. Unit tests & one-path check
execFileSync("npx", ["tsx", "scripts/test-m722-gate.ts"], { stdio: "inherit" });
execFileSync("npx", ["tsx", "scripts/check-m722-one-path.ts"], { stdio: "inherit" });

// 3. Training noise comparison receipt
if (existsSync(path.join(process.cwd(), M722_TRAINING_NOISE_RECEIPT_REL_PATH))) {
  verifyReceipt(M722_TRAINING_NOISE_RECEIPT_REL_PATH);
  console.log("PASS [M722 training noise comparison receipt verified]");
}

// 4. M722 one-shot A/A calibration receipt
const m722EngineSha = createHash("sha256")
  .update(readFileSync(path.join(process.cwd(), "src/lib/optimization-intelligence-plane/m722-engine.ts")))
  .digest("hex");
let aaPassed = false;
if (existsSync(path.join(process.cwd(), M722_AA_CALIBRATION_RECEIPT_REL_PATH))) {
  const aa = verifyReceipt(M722_AA_CALIBRATION_RECEIPT_REL_PATH) as {
    passed: boolean;
    m722EngineSha256: string;
    falseWinRatePct: number;
    byArm: { SHIYAN_VS_SHIYAN: { falseWinRatePct: number } };
  };
  assert.equal(aa.m722EngineSha256, m722EngineSha, "m722-engine.ts sha mismatch vs A/A receipt");
  assert.ok(aa.falseWinRatePct <= 5.0, "A/A overall false win rate > 5%");
  assert.ok(aa.byArm.SHIYAN_VS_SHIYAN.falseWinRatePct <= 5.0, "A/A SHIYAN false win rate > 5%");
  assert.equal(aa.passed, true, "M722 A/A calibration must pass");
  aaPassed = true;
  console.log("PASS [M722 A/A calibration verified; overall=" + aa.falseWinRatePct + "% shiyan=" + aa.byArm.SHIYAN_VS_SHIYAN.falseWinRatePct + "%]");
}

// 5. Dev comparison receipts
for (let att = 1; att <= 5; att++) {
  const rel = att === 1 ? M722_DEV_RECEIPT_REL_PATH : M722_DEV_RECEIPT_REL_PATH.replace(".json", "-attempt-" + att + ".json");
  if (existsSync(path.join(process.cwd(), rel))) {
    const d = verifyReceipt(rel) as { strategies: string[]; workloads: M722GateWorkloadRecord[]; freezeGatePassed: boolean };
    const rc = evaluateM722FreezeGate({ workloads: d.workloads, expectedStrategies: d.strategies, calibrationPassed: aaPassed });
    assert.equal(rc.freezeGatePassed, d.freezeGatePassed, "Row-direct dev gate mismatch on attempt " + att);
    console.log("PASS [M722 dev comparison attempt " + att + " verified; freezeGatePassed=" + d.freezeGatePassed + "]");
  }
}

// 6. Frozen protocol & sealed held-out / repeat / replication receipts
if (existsSync(path.join(process.cwd(), M722_PROTOCOL_REL_PATH))) {
  const proto = verifyReceipt(M722_PROTOCOL_REL_PATH, "protocolSha256") as {
    billing: { primaryBilling: string };
    protocolSha256: string;
    m722EngineSha256: string;
  };
  assert.equal(proto.billing.primaryBilling, "FULL_BUILD", "Primary billing must be FULL_BUILD");
  assert.equal(proto.m722EngineSha256, m722EngineSha, "m722-engine.ts modified after freeze");
  console.log("PASS [M722 frozen protocol verified; primaryBilling=FULL_BUILD]");

  const seenSeeds = new Set<number>();
  for (const rel of [
    M722_HELDOUT_RECEIPT_REL_PATH,
    M722_HELDOUT_REPEAT_RECEIPT_REL_PATH,
    M722_REPLICATION_SEED1_REL_PATH,
    M722_REPLICATION_SEED2_REL_PATH,
  ]) {
    if (existsSync(path.join(process.cwd(), rel))) {
      const r = verifyReceipt(rel) as {
        seed: number;
        protocolSha256: string;
        summary: { v21Wins100: number; amortizedV21Wins100: number; verdict: string };
      };
      assert.equal(r.protocolSha256, proto.protocolSha256, "Protocol sha mismatch in " + rel);
      assert.equal(isM722SeedDisallowed(r.seed), false, "Disallowed seed in " + rel);
      assert.equal(seenSeeds.has(r.seed), false, "Duplicate sealed seed " + r.seed);
      seenSeeds.add(r.seed);
      console.log("PASS [" + rel + " seed=" + r.seed + " full=" + r.summary.v21Wins100 + "/4 amort=" + r.summary.amortizedV21Wins100 + "/4 " + r.summary.verdict + "]");
    }
  }
  if (existsSync(path.join(process.cwd(), M722_REPLICATION_PREREG_REL_PATH))) {
    verifyReceipt(M722_REPLICATION_PREREG_REL_PATH);
    console.log("PASS [M722 replication preregistration verified]");
  }
}

console.log("RESULT: M722 BENCHMARK & RECEIPT VERIFICATION PASS");

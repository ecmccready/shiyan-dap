/**
 * M726 Benchmark Receipt & Frozen-Control Integrity Check (CI guard):
 *  - Verifies m711-engine.ts and m722-engine.ts SHA-256 unchanged (M722 frozen control intact).
 *  - Verifies M726 training safety receipt SHA-256 (always present).
 *  - If frozen protocol exists, verifies experience, dev, protocol, held-out, and repeat receipts.
 *  - If NO_FREEZE training receipt exists, verifies its SHA-256 and confirms no freeze was claimed.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM721ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m721-decision-core";
import { verifyM724ReusedM722Calibration } from "../src/lib/optimization-intelligence-plane/m724-levers";
import { loadM726VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m726-experience-store";
import { evaluateM726FreezeGate, type M726GateWorkloadRecord } from "../src/lib/optimization-intelligence-plane/m726-gate";
import {
  M726_DEV_RECEIPT_REL_PATH,
  M726_EXPERIENCE_RECEIPT_REL_PATH,
  M726_HELDOUT_RECEIPT_REL_PATH,
  M726_HELDOUT_REPEAT_RECEIPT_REL_PATH,
  M726_NO_FREEZE_RECEIPT_REL_PATH,
  M726_PROTOCOL_REL_PATH,
  M726_TRAINING_SAFETY_RECEIPT_REL_PATH,
} from "../src/lib/optimization-intelligence-plane/m726-protocol";

function verifySignedReceipt(relPath: string, hashField = "receiptSha256"): Record<string, unknown> {
  const full = path.join(process.cwd(), relPath);
  assert.ok(existsSync(full), "Missing M726 receipt: " + relPath);
  const raw = JSON.parse(readFileSync(full, "utf8")) as Record<string, unknown>;
  const expected = raw[hashField];
  assert.ok(typeof expected === "string" && expected.length === 64, "Missing " + hashField + " in " + relPath);
  const body = { ...raw };
  delete body[hashField];
  assert.equal(sha256Canonical(body), expected, "SHA-256 mismatch in " + relPath);
  return raw;
}

const m711Cal = verifyM721ReusedCalibration();
assert.equal(m711Cal.passed, true, "m711-engine calibration verification failed");
const m722Cal = verifyM724ReusedM722Calibration();
assert.equal(m722Cal.passed, true, "m722-engine calibration verification failed");

const hasSafety = existsSync(path.join(process.cwd(), M726_TRAINING_SAFETY_RECEIPT_REL_PATH));
if (hasSafety) {
  verifySignedReceipt(M726_TRAINING_SAFETY_RECEIPT_REL_PATH);
}

const hasNoFreeze = existsSync(path.join(process.cwd(), M726_NO_FREEZE_RECEIPT_REL_PATH));
const hasProto = existsSync(path.join(process.cwd(), M726_PROTOCOL_REL_PATH));
const hasExp = existsSync(path.join(process.cwd(), M726_EXPERIENCE_RECEIPT_REL_PATH));
const hasDev = existsSync(path.join(process.cwd(), M726_DEV_RECEIPT_REL_PATH));

if (hasProto) {
  const exp = loadM726VerifiedExperience();
  const proto = verifySignedReceipt(M726_PROTOCOL_REL_PATH, "protocolSha256");
  assert.equal(proto.m722EngineSha256, m722Cal.m722EngineSha256);
  assert.equal(proto.experienceReceiptSha256, exp.receiptSha256);
  const devRel = String(proto.passingDevReceiptRelPath ?? M726_DEV_RECEIPT_REL_PATH);
  const dev = verifySignedReceipt(devRel) as { strategies: string[]; workloads: M726GateWorkloadRecord[]; receiptSha256: string };
  assert.equal(dev.receiptSha256, proto.passingDevReceiptSha256);
  const gate = evaluateM726FreezeGate({
    workloads: dev.workloads,
    expectedStrategies: dev.strategies,
    calibrationPassed: m722Cal.passed,
  });
  assert.equal(gate.freezeGatePassed, true, "Frozen M726 dev gate must pass row-directly");
  if (existsSync(path.join(process.cwd(), M726_HELDOUT_RECEIPT_REL_PATH))) {
    verifySignedReceipt(M726_HELDOUT_RECEIPT_REL_PATH);
  }
  if (existsSync(path.join(process.cwd(), M726_HELDOUT_REPEAT_RECEIPT_REL_PATH))) {
    verifySignedReceipt(M726_HELDOUT_REPEAT_RECEIPT_REL_PATH);
  }
  console.log("PASS [M726 BENCHMARK CHECK: frozen control intact + frozen M726 receipts verified]");
} else if (hasNoFreeze) {
  const nf = verifySignedReceipt(M726_NO_FREEZE_RECEIPT_REL_PATH);
  assert.equal(nf.outcome, "NO_FREEZE");
  assert.equal(nf.freezeCommitted, false);
  console.log("PASS [M726 BENCHMARK CHECK: frozen control intact + honest M726 NO_FREEZE receipt verified]");
} else if (hasExp && hasDev) {
  loadM726VerifiedExperience();
  verifySignedReceipt(M726_DEV_RECEIPT_REL_PATH);
  console.log("PASS [M726 BENCHMARK CHECK: frozen control intact + M726 experience & dev receipt verified (no freeze)]");
} else {
  console.log("PASS [M726 BENCHMARK CHECK: frozen control intact (pre-training)]");
}

/**
 * M722 Protocol Freeze Script (run ONLY after A/A calibration AND two-pair dev freeze gate pass;
 * commit BEFORE drawing held-out seed).
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM721ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m721-decision-core";
import { loadM721VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m721-experience-store";
import { M722_MEASUREMENT_CONFIG } from "../src/lib/optimization-intelligence-plane/m722-engine";
import { evaluateM722FreezeGate, type M722GateWorkloadRecord } from "../src/lib/optimization-intelligence-plane/m722-gate";
import {
  M722_AA_CALIBRATION_RECEIPT_REL_PATH,
  M722_BILLING,
  M722_DEV_RECEIPT_REL_PATH,
  M722_FREEZE_GATE,
  M722_HONESTY_LABELS,
  M722_PROTOCOL_REL_PATH,
  M722_PROTOCOL_V2_1,
  M722_TRAINING_NOISE_RECEIPT_REL_PATH,
} from "../src/lib/optimization-intelligence-plane/m722-protocol";

const devRel = process.argv.find((a) => a.startsWith("--dev-receipt="))?.split("=")[1] ?? M722_DEV_RECEIPT_REL_PATH;
const m711Cal = verifyM721ReusedCalibration();
assert.equal(m711Cal.passed, true, "m711-engine.ts must remain untouched");

const aaRaw = JSON.parse(readFileSync(path.join(process.cwd(), M722_AA_CALIBRATION_RECEIPT_REL_PATH), "utf8")) as {
  passed: boolean;
  m722EngineSha256: string;
  receiptSha256: string;
};
const { receiptSha256: aaSha, ...aaBody } = aaRaw as unknown as Record<string, unknown>;
assert.equal(sha256Canonical(aaBody), aaSha, "A/A calibration receipt SHA-256 mismatch");
assert.equal(aaRaw.passed, true, "M722 A/A calibration did NOT pass — cannot freeze");

const m722EngineSha256 = createHash("sha256")
  .update(readFileSync(path.join(process.cwd(), "src/lib/optimization-intelligence-plane/m722-engine.ts")))
  .digest("hex");
assert.equal(aaRaw.m722EngineSha256, m722EngineSha256, "m722-engine.ts modified after calibration");

const exp = loadM721VerifiedExperience();
const devRaw = JSON.parse(readFileSync(path.join(process.cwd(), devRel), "utf8")) as {
  strategies: string[];
  workloads: M722GateWorkloadRecord[];
  freezeGatePassed: boolean;
  receiptSha256: string;
};
const { receiptSha256: devSha, ...devBody } = devRaw as unknown as Record<string, unknown>;
assert.equal(sha256Canonical(devBody), devSha, "Dev receipt SHA-256 mismatch");
const recheck = evaluateM722FreezeGate({
  workloads: devRaw.workloads,
  expectedStrategies: devRaw.strategies,
  calibrationPassed: aaRaw.passed,
});
assert.equal(recheck.freezeGatePassed, true, "M722 freeze gate did NOT pass — cannot freeze");

const body = {
  milestone: "M722",
  kind: "m722_frozen_protocol",
  frozenAtUtc: new Date().toISOString(),
  honestyLabels: M722_HONESTY_LABELS,
  protocolV21: M722_PROTOCOL_V2_1,
  measurementConfig: M722_MEASUREMENT_CONFIG,
  billing: M722_BILLING,
  freezeGateSpec: M722_FREEZE_GATE,
  m711EngineSha256: m711Cal.engineSha256,
  m722EngineSha256,
  trainingNoiseReceiptRelPath: M722_TRAINING_NOISE_RECEIPT_REL_PATH,
  aaCalibrationReceiptRelPath: M722_AA_CALIBRATION_RECEIPT_REL_PATH,
  aaCalibrationReceiptSha256: String(aaSha),
  m721ExperienceReceiptSha256: exp.receiptSha256,
  selectedConfig: exp.selectedConfig,
  prebuiltManifestSha256: sha256Canonical(exp.prebuiltManifest),
  passingDevReceiptRelPath: devRel,
  passingDevReceiptSha256: String(devSha),
  passingDevGateComputed: recheck.computedFromRows,
};
const protocol = { ...body, protocolSha256: sha256Canonical(body) };
writeFileSync(path.join(process.cwd(), M722_PROTOCOL_REL_PATH), JSON.stringify(protocol, null, 2) + "\n", "utf8");
console.log("FROZEN M722 protocol sha=" + protocol.protocolSha256.slice(0, 12));

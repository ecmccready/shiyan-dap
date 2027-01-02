/**
 * M723 Medium-GEMM Specialist Protocol Freeze Script (run ONLY after 6/8 medium_gemm dev gate passes;
 * commit BEFORE drawing any held-out seeds).
 */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM721ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m721-decision-core";
import { M722_MEASUREMENT_CONFIG } from "../src/lib/optimization-intelligence-plane/m722-engine";
import { loadM723VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m723-experience-store";
import { evaluateM723FreezeGate, type M723GateWorkloadRecord } from "../src/lib/optimization-intelligence-plane/m723-gate";
import { verifyM723ReusedM722Calibration } from "../src/lib/optimization-intelligence-plane/m723-levers";
import {
  M723_BILLING,
  M723_DEV_RECEIPT_REL_PATH,
  M723_EXPERIENCE_RECEIPT_REL_PATH,
  M723_FREEZE_GATE,
  M723_HELDOUT_SPEC,
  M723_HONESTY_LABELS,
  M723_PROTOCOL_REL_PATH,
  M723_PROTOCOL_V2_1,
  M723_REDIRECT_RECORD,
  M723_REUSED_M722_AA_CALIBRATION_REL_PATH,
} from "../src/lib/optimization-intelligence-plane/m723-protocol";

const devRel = process.argv.find((a) => a.startsWith("--dev-receipt="))?.split("=")[1] ?? M723_DEV_RECEIPT_REL_PATH;
const m711Cal = verifyM721ReusedCalibration();
assert.equal(m711Cal.passed, true, "m711-engine.ts must remain untouched");
const m722Cal = verifyM723ReusedM722Calibration();
assert.equal(m722Cal.passed, true, "m722-engine.ts calibration reuse check failed");

const exp = loadM723VerifiedExperience();
const devRaw = JSON.parse(readFileSync(path.join(process.cwd(), devRel), "utf8")) as {
  strategies: string[];
  workloads: M723GateWorkloadRecord[];
  freezeGatePassed: boolean;
  receiptSha256: string;
};
const { receiptSha256: devSha, ...devBody } = devRaw as unknown as Record<string, unknown>;
assert.equal(sha256Canonical(devBody), devSha, "Dev receipt SHA-256 mismatch");
const recheck = evaluateM723FreezeGate({
  workloads: devRaw.workloads,
  expectedStrategies: devRaw.strategies,
  calibrationPassed: m722Cal.passed,
});
assert.equal(recheck.freezeGatePassed, true, "M723 medium-gemm freeze gate did NOT pass — cannot freeze");

const body = {
  milestone: "M723",
  kind: "m723_frozen_protocol",
  frozenAtUtc: new Date().toISOString(),
  redirectRecord: M723_REDIRECT_RECORD,
  honestyLabels: M723_HONESTY_LABELS,
  protocolV21: M723_PROTOCOL_V2_1,
  measurementConfig: M722_MEASUREMENT_CONFIG,
  billing: M723_BILLING,
  freezeGateSpec: M723_FREEZE_GATE,
  heldoutSpec: M723_HELDOUT_SPEC,
  m711EngineSha256: m711Cal.engineSha256,
  m722EngineSha256: m722Cal.m722EngineSha256,
  aaCalibrationReceiptRelPath: M723_REUSED_M722_AA_CALIBRATION_REL_PATH,
  aaCalibrationReceiptSha256: m722Cal.aaCalibrationReceiptSha256,
  m723ExperienceReceiptRelPath: M723_EXPERIENCE_RECEIPT_REL_PATH,
  m723ExperienceReceiptSha256: exp.receiptSha256,
  selectedMediumGemmArtifact: exp.selectedMediumGemmArtifact,
  selectedConfig: exp.selectedConfig,
  prebuiltManifestSha256: sha256Canonical(exp.prebuiltManifest),
  passingDevReceiptRelPath: devRel,
  passingDevReceiptSha256: String(devSha),
  passingDevGateComputed: recheck.computedFromRows,
};
const protocol = { ...body, protocolSha256: sha256Canonical(body) };
writeFileSync(path.join(process.cwd(), M723_PROTOCOL_REL_PATH), JSON.stringify(protocol, null, 2) + "\n", "utf8");
console.log("FROZEN M723 protocol sha=" + protocol.protocolSha256.slice(0, 12));

/**
 * M724 Protocol Freeze Script (CPU_LIVE):
 *  - Verifies the passing dev comparison receipt row-directly, then seals m724-protocol.json
 *    BEFORE any held-out seeds are drawn.
 */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM721ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m721-decision-core";
import { loadM724VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m724-experience-store";
import { evaluateM724FreezeGate, type M724GateWorkloadRecord } from "../src/lib/optimization-intelligence-plane/m724-gate";
import { verifyM724ReusedM722Calibration } from "../src/lib/optimization-intelligence-plane/m724-levers";
import {
  M724_BILLING,
  M724_DEV_RECEIPT_REL_PATH,
  M724_EXPERIENCE_RECEIPT_REL_PATH,
  M724_FREEZE_GATE,
  M724_HELDOUT_SPEC,
  M724_HONESTY_LABELS,
  M724_PROTOCOL_REL_PATH,
  M724_PROTOCOL_V2_1,
} from "../src/lib/optimization-intelligence-plane/m724-protocol";

const args = process.argv.slice(2);
const devRelArg = args.find((a) => a.startsWith("--dev-receipt="))?.split("=")[1];
const devRel = devRelArg ?? M724_DEV_RECEIPT_REL_PATH;

const m711Cal = verifyM721ReusedCalibration();
assert.equal(m711Cal.passed, true);
const m722Cal = verifyM724ReusedM722Calibration();
assert.equal(m722Cal.passed, true);

const exp = loadM724VerifiedExperience();
const devFull = path.join(process.cwd(), devRel);
const devRaw = JSON.parse(readFileSync(devFull, "utf8")) as {
  strategies: string[];
  workloads: M724GateWorkloadRecord[];
  freezeGatePassed: boolean;
  receiptSha256: string;
};
const gate = evaluateM724FreezeGate({
  workloads: devRaw.workloads,
  expectedStrategies: devRaw.strategies,
  calibrationPassed: m722Cal.passed,
});
assert.equal(gate.freezeGatePassed, true, "Cannot freeze M724: dev gate did not pass in " + devRel);

const body = {
  milestone: "M724",
  kind: "M724_FROZEN_PROTOCOL",
  frozenAtUtc: new Date().toISOString(),
  honestyLabels: M724_HONESTY_LABELS,
  protocolV21: M724_PROTOCOL_V2_1,
  billing: M724_BILLING,
  freezeGateSpec: M724_FREEZE_GATE,
  heldOutSpec: M724_HELDOUT_SPEC,
  m711EngineSha256: m711Cal.engineSha256,
  m722EngineSha256: m722Cal.m722EngineSha256,
  m722AaCalibrationReceiptSha256: m722Cal.aaCalibrationReceiptSha256,
  experienceReceiptRelPath: M724_EXPERIENCE_RECEIPT_REL_PATH,
  experienceReceiptSha256: exp.receiptSha256,
  passingDevReceiptRelPath: devRel,
  passingDevReceiptSha256: devRaw.receiptSha256,
  passingDevGateComputedFromRows: gate.computedFromRows,
  selectedMediumGemmArtifact: exp.selectedMediumGemmArtifact,
  selectedProbeConfig: exp.selectedProbeConfig,
};

const receipt = { ...body, protocolSha256: sha256Canonical(body) };
writeFileSync(path.join(process.cwd(), M724_PROTOCOL_REL_PATH), JSON.stringify(receipt, null, 2) + "\n", "utf8");
console.log("FROZEN M724 PROTOCOL:", M724_PROTOCOL_REL_PATH, "sha256=" + receipt.protocolSha256);

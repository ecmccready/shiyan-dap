/**
 * M726 Protocol Freeze Script (CPU_LIVE):
 *  - Verifies passing dev comparison receipt row-directly, then seals m726-protocol.json
 *    BEFORE any held-out seeds are drawn.
 */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM721ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m721-decision-core";
import { verifyM724ReusedM722Calibration } from "../src/lib/optimization-intelligence-plane/m724-levers";
import { loadM726VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m726-experience-store";
import { evaluateM726FreezeGate, type M726GateWorkloadRecord } from "../src/lib/optimization-intelligence-plane/m726-gate";
import {
  M726_BILLING,
  M726_DEV_RECEIPT_REL_PATH,
  M726_EXPERIENCE_RECEIPT_REL_PATH,
  M726_FREEZE_GATE,
  M726_HELDOUT_SPEC,
  M726_HONESTY_LABELS,
  M726_PROTOCOL_REL_PATH,
  M726_PROTOCOL_V2_1,
} from "../src/lib/optimization-intelligence-plane/m726-protocol";

const args = process.argv.slice(2);
const devRelArg = args.find((a) => a.startsWith("--dev-receipt="))?.split("=")[1];
const devRel = devRelArg ?? M726_DEV_RECEIPT_REL_PATH;

const m711Cal = verifyM721ReusedCalibration();
assert.equal(m711Cal.passed, true);
const m722Cal = verifyM724ReusedM722Calibration();
assert.equal(m722Cal.passed, true);

const exp = loadM726VerifiedExperience();
const devFull = path.join(process.cwd(), devRel);
const devRaw = JSON.parse(readFileSync(devFull, "utf8")) as {
  strategies: string[];
  workloads: M726GateWorkloadRecord[];
  freezeGatePassed: boolean;
  receiptSha256: string;
};
const gate = evaluateM726FreezeGate({
  workloads: devRaw.workloads,
  expectedStrategies: devRaw.strategies,
  calibrationPassed: m722Cal.passed,
});
assert.equal(gate.freezeGatePassed, true, "Cannot freeze M726: dev gate did not pass in " + devRel);

const body = {
  milestone: "M726",
  kind: "M726_FROZEN_PROTOCOL",
  frozenAtUtc: new Date().toISOString(),
  honestyLabels: M726_HONESTY_LABELS,
  protocolV21: M726_PROTOCOL_V2_1,
  billing: M726_BILLING,
  freezeGateSpec: M726_FREEZE_GATE,
  heldOutSpec: M726_HELDOUT_SPEC,
  m711EngineSha256: m711Cal.engineSha256,
  m722EngineSha256: m722Cal.m722EngineSha256,
  m722AaCalibrationReceiptSha256: m722Cal.aaCalibrationReceiptSha256,
  experienceReceiptRelPath: M726_EXPERIENCE_RECEIPT_REL_PATH,
  experienceReceiptSha256: exp.receiptSha256,
  passingDevReceiptRelPath: devRel,
  passingDevReceiptSha256: devRaw.receiptSha256,
  passingDevGateComputedFromRows: gate.computedFromRows,
  selectedBuildKey: exp.selectedBuildKey,
  selectedMediumGemmArtifact: exp.selectedMediumGemmArtifact,
  monitorConfig: exp.monitorConfig,
  posteriorModelSummary: exp.posteriorModel.losoSummary,
};

const receipt = { ...body, protocolSha256: sha256Canonical(body) };
writeFileSync(path.join(process.cwd(), M726_PROTOCOL_REL_PATH), JSON.stringify(receipt, null, 2) + "\n", "utf8");
console.log("FROZEN M726 PROTOCOL:", M726_PROTOCOL_REL_PATH, "sha256=" + receipt.protocolSha256);

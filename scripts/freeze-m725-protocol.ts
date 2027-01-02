/**
 * M725 Protocol Freeze Script (CPU_LIVE):
 *  - Verifies passing dev comparison receipt row-directly, then seals m725-protocol.json
 *    BEFORE any held-out seeds are drawn.
 */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM721ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m721-decision-core";
import { verifyM724ReusedM722Calibration } from "../src/lib/optimization-intelligence-plane/m724-levers";
import { loadM725VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m725-experience-store";
import { evaluateM725FreezeGate, type M725GateWorkloadRecord } from "../src/lib/optimization-intelligence-plane/m725-gate";
import {
  M725_BILLING,
  M725_DEV_RECEIPT_REL_PATH,
  M725_EXPERIENCE_RECEIPT_REL_PATH,
  M725_FREEZE_GATE,
  M725_HELDOUT_SPEC,
  M725_HONESTY_LABELS,
  M725_PROTOCOL_REL_PATH,
  M725_PROTOCOL_V2_1,
} from "../src/lib/optimization-intelligence-plane/m725-protocol";

const args = process.argv.slice(2);
const devRelArg = args.find((a) => a.startsWith("--dev-receipt="))?.split("=")[1];
const devRel = devRelArg ?? M725_DEV_RECEIPT_REL_PATH;

const m711Cal = verifyM721ReusedCalibration();
assert.equal(m711Cal.passed, true);
const m722Cal = verifyM724ReusedM722Calibration();
assert.equal(m722Cal.passed, true);

const exp = loadM725VerifiedExperience();
const devFull = path.join(process.cwd(), devRel);
const devRaw = JSON.parse(readFileSync(devFull, "utf8")) as {
  strategies: string[];
  workloads: M725GateWorkloadRecord[];
  freezeGatePassed: boolean;
  receiptSha256: string;
};
const gate = evaluateM725FreezeGate({
  workloads: devRaw.workloads,
  expectedStrategies: devRaw.strategies,
  calibrationPassed: m722Cal.passed,
});
assert.equal(gate.freezeGatePassed, true, "Cannot freeze M725: dev gate did not pass in " + devRel);

const body = {
  milestone: "M725",
  kind: "M725_FROZEN_PROTOCOL",
  frozenAtUtc: new Date().toISOString(),
  honestyLabels: M725_HONESTY_LABELS,
  protocolV21: M725_PROTOCOL_V2_1,
  billing: M725_BILLING,
  freezeGateSpec: M725_FREEZE_GATE,
  heldOutSpec: M725_HELDOUT_SPEC,
  m711EngineSha256: m711Cal.engineSha256,
  m722EngineSha256: m722Cal.m722EngineSha256,
  m722AaCalibrationReceiptSha256: m722Cal.aaCalibrationReceiptSha256,
  experienceReceiptRelPath: M725_EXPERIENCE_RECEIPT_REL_PATH,
  experienceReceiptSha256: exp.receiptSha256,
  passingDevReceiptRelPath: devRel,
  passingDevReceiptSha256: devRaw.receiptSha256,
  passingDevGateComputedFromRows: gate.computedFromRows,
  selectedBuildKey: exp.selectedBuildKey,
  selectedMediumGemmArtifact: exp.selectedMediumGemmArtifact,
  canaryConfig: exp.canaryConfig,
  posteriorModelSummary: exp.posteriorModel.losoSummary,
};

const receipt = { ...body, protocolSha256: sha256Canonical(body) };
writeFileSync(path.join(process.cwd(), M725_PROTOCOL_REL_PATH), JSON.stringify(receipt, null, 2) + "\n", "utf8");
console.log("FROZEN M725 PROTOCOL:", M725_PROTOCOL_REL_PATH, "sha256=" + receipt.protocolSha256);

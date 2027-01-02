/**
 * M721 Protocol Freeze Script (run ONLY after two-pair dev freeze gate passes; commit BEFORE drawing held-out seed).
 */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM721ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m721-decision-core";
import { loadM721VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m721-experience-store";
import { evaluateM721FreezeGate, type M721GateWorkloadRecord } from "../src/lib/optimization-intelligence-plane/m721-gate";
import {
  M721_BILLING,
  M721_DEV_RECEIPT_REL_PATH,
  M721_EXPERIENCE_RECEIPT_REL_PATH,
  M721_FREEZE_GATE,
  M721_HONESTY_LABELS,
  M721_PROTOCOL_REL_PATH,
  M721_PROTOCOL_V2_1,
} from "../src/lib/optimization-intelligence-plane/m721-protocol";

const devRel = process.argv.find((a) => a.startsWith("--dev-receipt="))?.split("=")[1] ?? M721_DEV_RECEIPT_REL_PATH;
const cal = verifyM721ReusedCalibration();
assert.equal(cal.passed, true, "Calibration reuse failed");
const exp = loadM721VerifiedExperience();

const devRaw = JSON.parse(readFileSync(path.join(process.cwd(), devRel), "utf8")) as {
  strategies: string[];
  workloads: M721GateWorkloadRecord[];
  freezeGatePassed: boolean;
  receiptSha256: string;
};
const { receiptSha256: devSha, ...devBody } = devRaw as unknown as Record<string, unknown>;
assert.equal(sha256Canonical(devBody), devSha, "Dev receipt SHA-256 mismatch");
const recheck = evaluateM721FreezeGate({
  workloads: devRaw.workloads,
  expectedStrategies: devRaw.strategies,
  calibrationPassed: cal.passed,
});
assert.equal(recheck.freezeGatePassed, true, "M721 freeze gate did NOT pass — cannot freeze");

const body = {
  milestone: "M721",
  kind: "m721_frozen_protocol",
  frozenAtUtc: new Date().toISOString(),
  honestyLabels: M721_HONESTY_LABELS,
  protocolV21: M721_PROTOCOL_V2_1,
  billing: M721_BILLING,
  freezeGateSpec: M721_FREEZE_GATE,
  calibrationReuse: cal,
  experienceReceiptRelPath: M721_EXPERIENCE_RECEIPT_REL_PATH,
  experienceReceiptSha256: exp.receiptSha256,
  selectedConfig: exp.selectedConfig,
  classPriors: exp.classPriors,
  prebuiltManifestSha256: sha256Canonical(exp.prebuiltManifest),
  passingDevReceiptRelPath: devRel,
  passingDevReceiptSha256: String(devSha),
  passingDevGateComputed: recheck.computedFromRows,
};
const protocol = { ...body, protocolSha256: sha256Canonical(body) };
writeFileSync(path.join(process.cwd(), M721_PROTOCOL_REL_PATH), JSON.stringify(protocol, null, 2) + "\n", "utf8");
console.log("FROZEN M721 protocol sha=" + protocol.protocolSha256.slice(0, 12));

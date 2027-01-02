import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM713ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m713-decision-core";
import { loadM713VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m713-experience-store";
import {
  M713_BUDGETS,
  M713_CALIBRATION_REUSE,
  M713_DEV_SEEDS_EXCLUDED,
  M713_FREEZE_GATE,
  M713_PROTOCOL_V2_1,
} from "../src/lib/optimization-intelligence-plane/m713-protocol";

const cal = verifyM713ReusedCalibration();
const exp = loadM713VerifiedExperience();
const body = {
  milestone: "M713",
  frozenAtUtc: new Date().toISOString(),
  protocolV21: M713_PROTOCOL_V2_1,
  calibrationReuse: { ...M713_CALIBRATION_REUSE, verified: cal, symmetricProbeAffectsCalibratedMeasurement: false },
  verifiedExperience: exp,
  freezeGate: M713_FREEZE_GATE,
  budgets: M713_BUDGETS,
  excludedSeeds: M713_DEV_SEEDS_EXCLUDED,
};
const receipt = { ...body, receiptSha256: sha256Canonical(body) };
const outPath = path.join(process.cwd(), "src/lib/optimization-intelligence-plane/receipts/m713-protocol.json");
mkdirSync(path.dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");
console.log("Froze M713 protocol at " + outPath + " sha256=" + receipt.receiptSha256);

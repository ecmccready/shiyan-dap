import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM712ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m712-decision-core";
import {
  M712_BUDGETS,
  M712_CALIBRATION_REUSE,
  M712_DEV_SEEDS_EXCLUDED,
  M712_FREEZE_GATE,
  M712_PROTOCOL_V2_1,
} from "../src/lib/optimization-intelligence-plane/m712-protocol";

const cal = verifyM712ReusedCalibration();
const body = {
  milestone: "M712",
  frozenAtUtc: new Date().toISOString(),
  protocolV21: M712_PROTOCOL_V2_1,
  calibrationReuse: { ...M712_CALIBRATION_REUSE, verified: cal },
  freezeGate: M712_FREEZE_GATE,
  budgets: M712_BUDGETS,
  excludedSeeds: M712_DEV_SEEDS_EXCLUDED,
};
const receipt = { ...body, receiptSha256: sha256Canonical(body) };
const outPath = path.join(process.cwd(), "src/lib/optimization-intelligence-plane/receipts/m712-protocol.json");
mkdirSync(path.dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");
console.log("Froze M712 protocol at " + outPath + " sha256=" + receipt.receiptSha256);

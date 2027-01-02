import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM714ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m714-decision-core";
import { loadM714VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m714-experience-store";
import {
  M714_BUDGETS,
  M714_CALIBRATION_REUSE,
  M714_DEV_SEEDS_EXCLUDED,
  M714_DEV_SEED_PAIRS,
  M714_FREEZE_GATE,
  M714_PAYBACK_CONFIRM,
  M714_PROTOCOL_V2_1,
} from "../src/lib/optimization-intelligence-plane/m714-protocol";

const args = process.argv.slice(2);
const devReceiptRel =
  args.find((a) => a.startsWith("--dev-receipt="))?.split("=")[1] ??
  "src/lib/optimization-intelligence-plane/receipts/m714-dev-comparison.json";

const cal = verifyM714ReusedCalibration();
if (!cal.passed) throw new Error("M714_CALIBRATION_FAILED");
const exp = loadM714VerifiedExperience();

const devFull = path.join(process.cwd(), devReceiptRel);
if (!existsSync(devFull)) throw new Error("M714_MISSING_DEV_RECEIPT: " + devReceiptRel);
const devRaw = JSON.parse(readFileSync(devFull, "utf8")) as { freezeGatePassed: boolean; receiptSha256: string };
if (!devRaw.freezeGatePassed) throw new Error("M714_FREEZE_GATE_FAILED: refusing to freeze protocol");

const body = {
  milestone: "M714" as const,
  frozenAtUtc: new Date().toISOString(),
  protocolV21: M714_PROTOCOL_V2_1,
  paybackConfirm: M714_PAYBACK_CONFIRM,
  calibrationReuse: { ...M714_CALIBRATION_REUSE, verified: cal, symmetricProbeAffectsCalibratedMeasurement: false },
  verifiedExperience: exp,
  freezeGate: M714_FREEZE_GATE,
  passingDevReceipt: { relPath: devReceiptRel, receiptSha256: devRaw.receiptSha256 },
  devSeedPairs: M714_DEV_SEED_PAIRS,
  budgets: M714_BUDGETS,
  excludedSeeds: M714_DEV_SEEDS_EXCLUDED,
};
const receipt = { ...body, receiptSha256: sha256Canonical(body) };
const outPath = path.join(process.cwd(), "src/lib/optimization-intelligence-plane/receipts/m714-protocol.json");
mkdirSync(path.dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");
console.log("Froze M714 protocol at " + outPath + " sha256=" + receipt.receiptSha256);

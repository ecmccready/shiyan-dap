import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM715ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m715-decision-core";
import { loadM715VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m715-experience-store";
import {
  M715_BUDGETS,
  M715_CALIBRATION_REUSE,
  M715_DEV_SEEDS_EXCLUDED,
  M715_DEV_SEED_PAIRS,
  M715_FREEZE_GATE,
  M715_HONESTY_LABELS,
  M715_PAYBACK_CONFIRM,
  M715_PRE_PROBE_SKIP,
  M715_PROTOCOL_REL_PATH,
  M715_PROTOCOL_V2_1,
  M715_TRAINING_SEEDS,
} from "../src/lib/optimization-intelligence-plane/m715-protocol";

const args = process.argv.slice(2);
const devReceiptRel =
  args.find((a) => a.startsWith("--dev-receipt="))?.split("=")[1] ??
  "src/lib/optimization-intelligence-plane/receipts/m715-dev-comparison.json";

const cal = verifyM715ReusedCalibration();
if (!cal.passed) throw new Error("M715_CALIBRATION_FAILED");
const exp = loadM715VerifiedExperience();

const devFull = path.join(process.cwd(), devReceiptRel);
if (!existsSync(devFull)) throw new Error("M715_MISSING_DEV_RECEIPT: " + devReceiptRel);
const devRaw = JSON.parse(readFileSync(devFull, "utf8")) as { freezeGatePassed: boolean; receiptSha256: string };
if (!devRaw.freezeGatePassed) throw new Error("M715_FREEZE_GATE_FAILED: refusing to freeze protocol");

const body = {
  milestone: "M715" as const,
  frozenAtUtc: new Date().toISOString(),
  honestyLabels: M715_HONESTY_LABELS,
  protocolV21: M715_PROTOCOL_V2_1,
  paybackConfirm: M715_PAYBACK_CONFIRM,
  preProbeSkip: M715_PRE_PROBE_SKIP,
  calibrationReuse: { ...M715_CALIBRATION_REUSE, verified: cal, symmetricProbeAffectsCalibratedMeasurement: false },
  verifiedExperience: exp,
  freezeGate: M715_FREEZE_GATE,
  passingDevReceipt: { relPath: devReceiptRel, receiptSha256: devRaw.receiptSha256 },
  trainingSeeds: M715_TRAINING_SEEDS,
  devSeedPairs: M715_DEV_SEED_PAIRS,
  budgets: M715_BUDGETS,
  excludedSeeds: M715_DEV_SEEDS_EXCLUDED,
};
const receipt = { ...body, receiptSha256: sha256Canonical(body) };
const outPath = path.join(process.cwd(), M715_PROTOCOL_REL_PATH);
mkdirSync(path.dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");
console.log("Froze M715 protocol at " + outPath + " sha256=" + receipt.receiptSha256);

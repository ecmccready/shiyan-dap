/**
 * Freeze M716 Protocol Receipt (CPU_LIVE). Refuses to freeze unless dev freeze gate passed.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM716ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m716-decision-core";
import { loadM716VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m716-experience-store";
import {
  M716_BUDGETS,
  M716_CALIBRATION_REUSE,
  M716_DEV_RECEIPT_REL_PATH,
  M716_DEV_SEEDS_EXCLUDED,
  M716_DEV_SEED_PAIRS,
  M716_FREEZE_GATE,
  M716_HONESTY_LABELS,
  M716_PAYBACK_CONFIRM,
  M716_PRE_PROBE_SKIP,
  M716_PROTOCOL_REL_PATH,
  M716_PROTOCOL_V2_1,
  M716_TRAINING_SEEDS,
} from "../src/lib/optimization-intelligence-plane/m716-protocol";

const args = process.argv.slice(2);
const devReceiptRel = args.find((a) => a.startsWith("--dev-receipt="))?.split("=")[1] ?? M716_DEV_RECEIPT_REL_PATH;

const cal = verifyM716ReusedCalibration();
if (!cal.passed) throw new Error("M716_CALIBRATION_FAILED");
const exp = loadM716VerifiedExperience();

const devFull = path.join(process.cwd(), devReceiptRel);
if (!existsSync(devFull)) throw new Error("M716_MISSING_DEV_RECEIPT: " + devReceiptRel);
const devRaw = JSON.parse(readFileSync(devFull, "utf8")) as { freezeGatePassed: boolean; receiptSha256: string };
if (!devRaw.freezeGatePassed) throw new Error("M716_FREEZE_GATE_FAILED: refusing to freeze protocol");

const body = {
  milestone: "M716" as const,
  frozenAtUtc: new Date().toISOString(),
  honestyLabels: M716_HONESTY_LABELS,
  protocolV21: M716_PROTOCOL_V2_1,
  paybackConfirm: M716_PAYBACK_CONFIRM,
  preProbeSkip: M716_PRE_PROBE_SKIP,
  calibrationReuse: { ...M716_CALIBRATION_REUSE, verified: cal, symmetricProbeAffectsCalibratedMeasurement: false },
  verifiedExperience: exp,
  freezeGate: M716_FREEZE_GATE,
  passingDevReceipt: { relPath: devReceiptRel, receiptSha256: devRaw.receiptSha256 },
  trainingSeeds: M716_TRAINING_SEEDS,
  devSeedPairs: M716_DEV_SEED_PAIRS,
  budgets: M716_BUDGETS,
  excludedSeeds: M716_DEV_SEEDS_EXCLUDED,
};
const receipt = { ...body, receiptSha256: sha256Canonical(body) };
const outPath = path.join(process.cwd(), M716_PROTOCOL_REL_PATH);
mkdirSync(path.dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");
console.log("Froze M716 protocol at " + outPath + " sha256=" + receipt.receiptSha256);

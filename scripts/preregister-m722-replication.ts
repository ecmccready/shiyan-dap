/**
 * M722 Confirmatory Replication Pre-Registration (committed BEFORE drawing replication seeds 1 & 2).
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { M722_MEASUREMENT_CONFIG } from "../src/lib/optimization-intelligence-plane/m722-engine";
import {
  M722_BILLING,
  M722_HELDOUT_RECEIPT_REL_PATH,
  M722_HELDOUT_REPEAT_RECEIPT_REL_PATH,
  M722_HONESTY_LABELS,
  M722_PROTOCOL_REL_PATH,
  M722_PROTOCOL_V2_1,
  M722_REPLICATION_PREREG_REL_PATH,
} from "../src/lib/optimization-intelligence-plane/m722-protocol";

const proto = JSON.parse(readFileSync(path.join(process.cwd(), M722_PROTOCOL_REL_PATH), "utf8")) as {
  protocolSha256: string;
  m722EngineSha256: string;
  m721ExperienceReceiptSha256: string;
  aaCalibrationReceiptSha256: string;
};
const ho1 = JSON.parse(readFileSync(path.join(process.cwd(), M722_HELDOUT_RECEIPT_REL_PATH), "utf8")) as {
  seed: number;
  receiptSha256: string;
  summary: { v21Wins100: number; worstPerJobDeltaPct: number };
};
const ho2 = JSON.parse(readFileSync(path.join(process.cwd(), M722_HELDOUT_REPEAT_RECEIPT_REL_PATH), "utf8")) as {
  seed: number;
  receiptSha256: string;
  summary: { v21Wins100: number; worstPerJobDeltaPct: number };
};
assert.ok(ho1.summary.v21Wins100 >= 3 && ho2.summary.v21Wins100 >= 3, "Both held-out and repeat must be >=3/4 full-build before replication");
const freezeCommitSha = String(execSync("git log -n 1 --format=%H -- " + M722_PROTOCOL_REL_PATH, { encoding: "utf8" })).trim();

const body = {
  milestone: "M722",
  kind: "m722_confirmatory_replication_preregistration",
  preregisteredAtUtc: new Date().toISOString(),
  honestyLabels: M722_HONESTY_LABELS,
  protocolV21: M722_PROTOCOL_V2_1,
  measurementConfig: M722_MEASUREMENT_CONFIG,
  billing: M722_BILLING,
  freezeCommitSha,
  protocolSha256: proto.protocolSha256,
  m722EngineSha256: proto.m722EngineSha256,
  aaCalibrationReceiptSha256: proto.aaCalibrationReceiptSha256,
  m721ExperienceReceiptSha256: proto.m721ExperienceReceiptSha256,
  priorHeldout: { seed: ho1.seed, fullBuildWins100: ho1.summary.v21Wins100, receiptSha256: ho1.receiptSha256 },
  priorRepeat: { seed: ho2.seed, fullBuildWins100: ho2.summary.v21Wins100, receiptSha256: ho2.receiptSha256 },
  replicationCriterion: {
    primaryBilling: "FULL_BUILD",
    requiredFreshSeeds: 2,
    minFullBuildV21WinsPerSeed: 3,
    maxWorstPerJobRegressionPct: 5.0,
    reportEitherWay: true,
  },
};
const receipt = { ...body, receiptSha256: sha256Canonical(body) };
writeFileSync(path.join(process.cwd(), M722_REPLICATION_PREREG_REL_PATH), JSON.stringify(receipt, null, 2) + "\n", "utf8");
console.log("PREREGISTERED M722 replication sha=" + receipt.receiptSha256.slice(0, 12));

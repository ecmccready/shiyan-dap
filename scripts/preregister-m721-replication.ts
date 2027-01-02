/**
 * M721 Confirmatory Replication Pre-Registration (committed BEFORE drawing replication seeds 1 & 2).
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM721ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m721-decision-core";
import {
  M721_BILLING,
  M721_HELDOUT_RECEIPT_REL_PATH,
  M721_HELDOUT_REPEAT_RECEIPT_REL_PATH,
  M721_HONESTY_LABELS,
  M721_PROTOCOL_REL_PATH,
  M721_PROTOCOL_V2_1,
  M721_REPLICATION_PREREG_REL_PATH,
} from "../src/lib/optimization-intelligence-plane/m721-protocol";

const cal = verifyM721ReusedCalibration();
assert.equal(cal.passed, true);
const proto = JSON.parse(readFileSync(path.join(process.cwd(), M721_PROTOCOL_REL_PATH), "utf8")) as { protocolSha256: string; experienceReceiptSha256: string };
const ho1 = JSON.parse(readFileSync(path.join(process.cwd(), M721_HELDOUT_RECEIPT_REL_PATH), "utf8")) as { seed: number; receiptSha256: string; summary: { v21Wins100: number; worstPerJobDeltaPct: number } };
const ho2 = JSON.parse(readFileSync(path.join(process.cwd(), M721_HELDOUT_REPEAT_RECEIPT_REL_PATH), "utf8")) as { seed: number; receiptSha256: string; summary: { v21Wins100: number; worstPerJobDeltaPct: number } };
assert.ok(ho1.summary.v21Wins100 >= 3 && ho2.summary.v21Wins100 >= 3, "Both held-out and repeat must be >=3/4 full-build before replication");
const freezeCommitSha = String(execSync("git log -n 1 --format=%H -- " + M721_PROTOCOL_REL_PATH, { encoding: "utf8" })).trim();

const body = {
  milestone: "M721",
  kind: "m721_confirmatory_replication_preregistration",
  preregisteredAtUtc: new Date().toISOString(),
  honestyLabels: M721_HONESTY_LABELS,
  protocolV21: M721_PROTOCOL_V2_1,
  billing: M721_BILLING,
  freezeCommitSha,
  protocolSha256: proto.protocolSha256,
  experienceReceiptSha256: proto.experienceReceiptSha256,
  frozenEngineSha256: cal.engineSha256,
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
writeFileSync(path.join(process.cwd(), M721_REPLICATION_PREREG_REL_PATH), JSON.stringify(receipt, null, 2) + "\n", "utf8");
console.log("PREREGISTERED M721 replication sha=" + receipt.receiptSha256.slice(0, 12));

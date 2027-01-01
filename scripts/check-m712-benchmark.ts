/**
 * M712 Benchmark & Integrity Checker (wired into CI).
 * Verifies:
 *  1. Byte-identical m711-engine.ts SHA-256 & reused M711 calibration receipt SHA-256.
 *  2. M712 Pareto archive receipt SHA-256, merge gate discipline, and training receipt SHA-256.
 *  3. Dev comparison receipt (fresh seeds 71200995 & 71200996 + prior attempt 71200997/71200998 recorded),
 *     shared baseline identical, and NO-FREEZE enforcement (no held-out receipt exists when gate failed).
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM712ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m712-decision-core";
import {
  M712_ARCHIVE_RECEIPT_REL_PATH,
  M712_TRAINING_RECEIPT_REL_PATH,
} from "../src/lib/optimization-intelligence-plane/m712-protocol";

function checkSha(filePath: string): Record<string, unknown> {
  const raw = JSON.parse(readFileSync(filePath, "utf8")) as Record<string, unknown>;
  const { receiptSha256, ...body } = raw;
  assert.equal(typeof receiptSha256, "string", "missing receiptSha256 in " + filePath);
  assert.equal(sha256Canonical(body), receiptSha256, "SHA-256 mismatch in " + filePath);
  return raw;
}

function main(): void {
  const root = process.cwd();
  const cal = verifyM712ReusedCalibration();
  assert.equal(cal.passed, true);

  const arch = checkSha(path.join(root, M712_ARCHIVE_RECEIPT_REL_PATH)) as {
    milestone: string;
    evidenceLabel: string;
    heldOutSeedKnown: boolean;
    mergeEvaluations: unknown[];
  };
  assert.equal(arch.milestone, "M712");
  assert.equal(arch.evidenceLabel, "CPU_LIVE");
  assert.equal(arch.heldOutSeedKnown, false);
  assert.ok(arch.mergeEvaluations.length >= 5);

  const train = checkSha(path.join(root, M712_TRAINING_RECEIPT_REL_PATH));
  assert.equal(train.milestone, "M712");
  assert.equal(train.evidenceLabel, "CPU_LIVE");

  const devPath = path.join(root, "docs/m712-dev-comparison.json");
  assert.ok(existsSync(devPath));
  const dev = JSON.parse(readFileSync(devPath, "utf8")) as {
    devSeeds: number[];
    priorDevAttempts: unknown[];
    workloads: unknown[];
    freezeGate: { sharedBaselineIdentical: boolean; aaCalibrationPassed: boolean; regressionWithinBound: boolean; v21N100Wins: number; passed: boolean };
  };
  assert.equal(dev.workloads.length, 8);
  assert.ok(dev.priorDevAttempts.length >= 1, "prior dev attempt on 71200997/71200998 must be recorded");
  assert.equal(dev.freezeGate.sharedBaselineIdentical, true);
  assert.equal(dev.freezeGate.aaCalibrationPassed, true);

  const heldoutPath = path.join(root, "src/lib/optimization-intelligence-plane/receipts/m712-sealed-heldout.json");
  if (!dev.freezeGate.passed) {
    assert.equal(existsSync(heldoutPath), false, "NO-FREEZE violation: held-out receipt exists despite failed freeze gate");
  }

  console.log(
    "M712_BENCHMARK_CHECK PASS: cal_reused=M711(" + cal.falseWins + "/" + cal.totalChecks + ", SHIYAN=" +
      cal.shiyanFalseWins + "/" + cal.shiyanChecks + ") | archive_sha256=OK | dev=" + dev.devSeeds.join("/") +
      " | worstRegPass=" + dev.freezeGate.regressionWithinBound + " | v21Wins=" + dev.freezeGate.v21N100Wins +
      "/8 | noFreezeEnforced=" + !dev.freezeGate.passed,
  );
}

main();

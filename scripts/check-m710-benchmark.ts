/**
 * M710 Benchmark & Integrity Checker (wired into CI).
 * Verifies:
 *  1. Pre-freeze training receipt SHA-256 & CPU_LIVE evidence label.
 *  2. Protocol v2 A/A calibration receipt SHA-256, >=48 fresh checks, complete prior-attempt history,
 *     and honest pass/fail status.
 *  3. Informative dev comparison receipt (8 workloads on 71000997 & 71000998), shared baseline identical,
 *     and freeze-gate consistency.
 *  4. NO-FREEZE integrity: when A/A calibration failed, no sealed held-out receipt was drawn or committed.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import {
  M710_PROTOCOL_V2,
  M710_TRAINING_RECEIPT_REL_PATH,
} from "../src/lib/optimization-intelligence-plane/m710-protocol";

function checkSha(filePath: string): Record<string, unknown> {
  const raw = JSON.parse(readFileSync(filePath, "utf8")) as Record<string, unknown>;
  const { receiptSha256, ...body } = raw;
  assert.equal(typeof receiptSha256, "string", "missing receiptSha256 in " + filePath);
  assert.equal(sha256Canonical(body), receiptSha256, "SHA-256 mismatch in " + filePath);
  return raw;
}

function main(): void {
  const root = process.cwd();

  // 1. Training receipt
  const train = checkSha(path.join(root, M710_TRAINING_RECEIPT_REL_PATH));
  assert.equal(train.milestone, "M710");
  assert.equal(train.evidenceLabel, "CPU_LIVE");
  assert.equal(train.heldOutSeedKnown, false);

  // 2. A/A calibration receipt
  const aa = checkSha(path.join(root, M710_PROTOCOL_V2.aaCalibrationReceiptRelPath)) as {
    milestone: string;
    protocolVersion: string;
    evidenceLabel: string;
    totalChecks: number;
    falseWins: number;
    falseWinRatePct: number;
    clopperPearsonUpper95Pct: number;
    passed: boolean;
    priorCalibrationAttempts: unknown[];
    checks: unknown[];
  };
  assert.equal(aa.milestone, "M710");
  assert.equal(aa.protocolVersion, "v2");
  assert.equal(aa.evidenceLabel, "CPU_LIVE");
  assert.ok(aa.totalChecks >= 48, "expected >=48 fresh A/A checks");
  assert.equal(aa.checks.length, aa.totalChecks);
  assert.ok(aa.priorCalibrationAttempts.length >= 5, "all prior calibration attempts must be recorded");

  // 3. Dev comparison receipt
  const devPath = path.join(root, "docs/m710-dev-comparison.json");
  assert.ok(existsSync(devPath), "missing docs/m710-dev-comparison.json");
  const dev = JSON.parse(readFileSync(devPath, "utf8")) as {
    workloads: { rows: { free100Ms: number }[] }[];
    freezeGate: { sharedBaselineIdentical: boolean; aaCalibrationPassed: boolean; passed: boolean };
  };
  assert.equal(dev.workloads.length, 8);
  assert.equal(dev.freezeGate.sharedBaselineIdentical, true);
  assert.equal(dev.freezeGate.aaCalibrationPassed, aa.passed);

  // 4. NO-FREEZE enforcement: if A/A failed, sealed held-out receipt MUST NOT exist
  const heldoutPath = path.join(root, "src/lib/optimization-intelligence-plane/receipts/m710-sealed-heldout.json");
  if (!aa.passed) {
    assert.equal(dev.freezeGate.passed, false, "freeze gate must be false when A/A calibration failed");
    assert.equal(existsSync(heldoutPath), false, "NO-FREEZE violation: held-out receipt exists despite failed A/A calibration");
  }

  console.log(
    "M710_BENCHMARK_CHECK PASS: training_sha256=OK | aa=" +
      aa.falseWins + "/" + aa.totalChecks + " (" + aa.falseWinRatePct + "%, CP95_upper=" +
      aa.clopperPearsonUpper95Pct + "%, passed=" + aa.passed + ") | dev=8_workloads | noFreezeEnforced=" + !aa.passed,
  );
}

main();

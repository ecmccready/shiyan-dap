/**
 * M711 Benchmark & Integrity Checker (wired into CI).
 * Verifies:
 *  1. Pre-freeze training receipt SHA-256 & CPU_LIVE evidence label.
 *  2. Protocol v2.1 A/A calibration receipt SHA-256, >=48 fresh checks, overall <=5% AND SHIYAN_VS_SHIYAN <=5%, 0 inconclusive.
 *  3. Dev comparison receipt (8 workloads on 71100997 & 71100998), shared baseline identical, freeze-gate consistency.
 *  4. NO-FREEZE integrity: when freezeGate.passed is false, no sealed held-out receipt exists.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import {
  M711_PROTOCOL_V2_1,
  M711_TRAINING_RECEIPT_REL_PATH,
} from "../src/lib/optimization-intelligence-plane/m711-protocol";

function checkSha(filePath: string): Record<string, unknown> {
  const raw = JSON.parse(readFileSync(filePath, "utf8")) as Record<string, unknown>;
  const { receiptSha256, ...body } = raw;
  assert.equal(typeof receiptSha256, "string", "missing receiptSha256 in " + filePath);
  assert.equal(sha256Canonical(body), receiptSha256, "SHA-256 mismatch in " + filePath);
  return raw;
}

function main(): void {
  const root = process.cwd();

  const train = checkSha(path.join(root, M711_TRAINING_RECEIPT_REL_PATH));
  assert.equal(train.milestone, "M711");
  assert.equal(train.evidenceLabel, "CPU_LIVE");
  assert.equal(train.heldOutSeedKnown, false);

  const aa = checkSha(path.join(root, M711_PROTOCOL_V2_1.aaCalibrationReceiptRelPath)) as {
    milestone: string;
    protocolVersion: string;
    evidenceLabel: string;
    totalChecks: number;
    falseWins: number;
    falseWinRatePct: number;
    clopperPearsonUpper95Pct: number;
    inconclusiveCount: number;
    byArm: { SHIYAN_VS_SHIYAN: { falseWins: number; checks: number; falseWinRatePct: number } };
    passed: boolean;
    checks: unknown[];
  };
  assert.equal(aa.milestone, "M711");
  assert.equal(aa.protocolVersion, "v2.1");
  assert.equal(aa.evidenceLabel, "CPU_LIVE");
  assert.ok(aa.totalChecks >= 48);
  assert.equal(aa.checks.length, aa.totalChecks);
  assert.equal(aa.inconclusiveCount, 0);
  assert.equal(aa.passed, true);
  assert.ok(aa.falseWinRatePct <= 5.0);
  assert.ok(aa.byArm.SHIYAN_VS_SHIYAN.falseWinRatePct <= 5.0);

  const devPath = path.join(root, "docs/m711-dev-comparison.json");
  assert.ok(existsSync(devPath), "missing docs/m711-dev-comparison.json");
  const dev = JSON.parse(readFileSync(devPath, "utf8")) as {
    workloads: unknown[];
    freezeGate: { sharedBaselineIdentical: boolean; aaCalibrationPassed: boolean; v21N100Wins: number; passed: boolean };
  };
  assert.equal(dev.workloads.length, 8);
  assert.equal(dev.freezeGate.sharedBaselineIdentical, true);
  assert.equal(dev.freezeGate.aaCalibrationPassed, true);

  const heldoutPath = path.join(root, "src/lib/optimization-intelligence-plane/receipts/m711-sealed-heldout.json");
  if (!dev.freezeGate.passed) {
    assert.equal(existsSync(heldoutPath), false, "NO-FREEZE violation: held-out receipt exists despite failed freeze gate");
  }

  console.log(
    "M711_BENCHMARK_CHECK PASS: training_sha256=OK | aa=" +
      aa.falseWins + "/" + aa.totalChecks + " (" + aa.falseWinRatePct + "%, SHIYAN=" +
      aa.byArm.SHIYAN_VS_SHIYAN.falseWins + "/" + aa.byArm.SHIYAN_VS_SHIYAN.checks + ", CP95_upper=" +
      aa.clopperPearsonUpper95Pct + "%, passed=true) | dev_v21_wins=" + dev.freezeGate.v21N100Wins +
      "/8 | noFreezeEnforced=" + !dev.freezeGate.passed,
  );
}

main();

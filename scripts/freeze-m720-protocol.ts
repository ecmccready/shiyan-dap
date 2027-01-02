/**
 * Freeze M720 Protocol Receipt (commit BEFORE drawing any held-out seed).
 * Requires M720 dev comparison freezeGatePassed === true (computed directly from rows) and calibration passed.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM720ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m720-decision-core";
import { loadM720VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m720-experience-store";
import { evaluateM720FreezeGate, type M720GateWorkloadRecord } from "../src/lib/optimization-intelligence-plane/m720-gate";
import {
  M720_BILLING,
  M720_BUDGETS,
  M720_DEV_RECEIPT_REL_PATH,
  M720_DEV_SEED_PAIRS,
  M720_DEV_SEEDS_EXCLUDED,
  M720_FREEZE_GATE,
  M720_GEMM_PROBE_GATE,
  M720_HONESTY_LABELS,
  M720_PAYBACK_CONFIRM,
  M720_PRE_PROBE_SKIP,
  M720_PROTOCOL_REL_PATH,
  M720_PROTOCOL_V2_1,
  M720_TRAINING_SEEDS,
} from "../src/lib/optimization-intelligence-plane/m720-protocol";

function main(): void {
  const args = process.argv.slice(2);
  const devRelArg = args.find((a) => a.startsWith("--dev-receipt="))?.split("=")[1] ?? M720_DEV_RECEIPT_REL_PATH;

  const cal = verifyM720ReusedCalibration();
  assert.equal(cal.passed, true, "Calibration reuse check failed");
  const exp = loadM720VerifiedExperience();
  const devPath = path.join(process.cwd(), devRelArg);
  assert.ok(existsSync(devPath), "Missing dev comparison receipt: " + devPath);
  const dev = JSON.parse(readFileSync(devPath, "utf8")) as {
    freezeGatePassed: boolean;
    receiptSha256: string;
    strategies: string[];
    gateChecks: Record<string, unknown>;
    workloads: M720GateWorkloadRecord[];
  };
  const { receiptSha256: devSha, ...devBody } = dev as unknown as Record<string, unknown>;
  assert.equal(sha256Canonical(devBody), devSha, "Dev receipt SHA-256 mismatch");
  assert.equal(dev.freezeGatePassed, true, "Refusing to freeze: M720 dev gate did not pass");

  const recheck = evaluateM720FreezeGate({
    workloads: dev.workloads,
    expectedStrategies: dev.strategies,
    calibrationPassed: cal.passed,
  });
  assert.equal(recheck.freezeGatePassed, true, "Row-direct gate recheck failed");

  const headSha = execSync("git rev-parse HEAD", { encoding: "utf8" }).trim();
  const body = {
    milestone: "M720" as const,
    kind: "M720_FROZEN_PROTOCOL" as const,
    frozenAtUtc: new Date().toISOString(),
    baseCommitShaAtFreeze: headSha,
    honestyLabels: M720_HONESTY_LABELS,
    protocolV21: M720_PROTOCOL_V2_1,
    billing: M720_BILLING,
    preProbeSkip: M720_PRE_PROBE_SKIP,
    gemmProbeGate: M720_GEMM_PROBE_GATE,
    paybackConfirm: M720_PAYBACK_CONFIRM,
    budgets: M720_BUDGETS,
    freezeGate: M720_FREEZE_GATE,
    trainingSeeds: [...M720_TRAINING_SEEDS],
    devSeedPairs: M720_DEV_SEED_PAIRS,
    devSeedsExcluded: [...M720_DEV_SEEDS_EXCLUDED],
    calibrationReuse: cal,
    experienceReceiptSha256: exp.receiptSha256,
    prebuiltManifestSha256: exp.prebuiltManifest.manifestSha256,
    devReceiptRelPath: devRelArg,
    devReceiptSha256: devSha,
    devGateChecks: recheck.gateChecks,
    devComputedFromRows: recheck.computedFromRows,
  };
  const receipt = { ...body, protocolSha256: sha256Canonical(body) };
  writeFileSync(path.join(process.cwd(), M720_PROTOCOL_REL_PATH), JSON.stringify(receipt, null, 2) + "\n");
  console.log("FROZEN M720 PROTOCOL:", M720_PROTOCOL_REL_PATH, "sha:", receipt.protocolSha256);
}

main();

/**
 * Freeze M718 Protocol Receipt (commit BEFORE drawing any held-out seed).
 * Requires M718 dev comparison freezeGatePassed === true (computed directly from rows) and calibration passed.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM718ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m718-decision-core";
import { loadM718VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m718-experience-store";
import { evaluateM718FreezeGate, type M718GateWorkloadRecord } from "../src/lib/optimization-intelligence-plane/m718-gate";
import {
  M718_BUDGETS,
  M718_DEV_RECEIPT_REL_PATH,
  M718_DEV_SEED_PAIRS,
  M718_DEV_SEEDS_EXCLUDED,
  M718_FREEZE_GATE,
  M718_GEMM_PROBE_GATE,
  M718_HONESTY_LABELS,
  M718_PART_A_REPLICATION_SEEDS,
  M718_PAYBACK_CONFIRM,
  M718_PREBUILT_BILLING,
  M718_PRE_PROBE_SKIP,
  M718_PROTOCOL_REL_PATH,
  M718_PROTOCOL_V2_1,
  M718_TRAINING_SEEDS,
} from "../src/lib/optimization-intelligence-plane/m718-protocol";

function main(): void {
  const args = process.argv.slice(2);
  const devRelArg = args.find((a) => a.startsWith("--dev-receipt="))?.split("=")[1] ?? M718_DEV_RECEIPT_REL_PATH;

  const cal = verifyM718ReusedCalibration();
  assert.equal(cal.passed, true, "Calibration reuse check failed");
  const exp = loadM718VerifiedExperience();
  const devPath = path.join(process.cwd(), devRelArg);
  assert.ok(existsSync(devPath), "Missing dev comparison receipt: " + devPath);
  const dev = JSON.parse(readFileSync(devPath, "utf8")) as {
    freezeGatePassed: boolean;
    receiptSha256: string;
    strategies: string[];
    gateChecks: Record<string, unknown>;
    workloads: M718GateWorkloadRecord[];
  };
  const { receiptSha256: devSha, ...devBody } = dev as unknown as Record<string, unknown>;
  assert.equal(sha256Canonical(devBody), devSha, "Dev receipt SHA-256 mismatch");
  assert.equal(dev.freezeGatePassed, true, "Refusing to freeze: M718 dev gate did not pass");

  // Re-verify gate directly from rows
  const recheck = evaluateM718FreezeGate({
    workloads: dev.workloads,
    expectedStrategies: dev.strategies,
    calibrationPassed: cal.passed,
  });
  assert.equal(recheck.freezeGatePassed, true, "Row-direct gate recheck failed");

  const headSha = execSync("git rev-parse HEAD", { encoding: "utf8" }).trim();
  const body = {
    milestone: "M718" as const,
    kind: "M718_FROZEN_PROTOCOL" as const,
    frozenAtUtc: new Date().toISOString(),
    parentHeadBeforeFreezeCommit: headSha,
    honestyLabels: M718_HONESTY_LABELS,
    protocolV21: M718_PROTOCOL_V2_1,
    budgets: M718_BUDGETS,
    prebuiltBilling: M718_PREBUILT_BILLING,
    gemmProbeGate: M718_GEMM_PROBE_GATE,
    paybackConfirm: M718_PAYBACK_CONFIRM,
    preProbeSkip: M718_PRE_PROBE_SKIP,
    freezeGateSpec: M718_FREEZE_GATE,
    partAReplicationSeedsDisallowed: M718_PART_A_REPLICATION_SEEDS,
    trainingSeeds: M718_TRAINING_SEEDS,
    devSeedPairs: M718_DEV_SEED_PAIRS,
    excludedSeeds: M718_DEV_SEEDS_EXCLUDED,
    calibrationReuse: cal,
    experienceReceiptSha256: exp.receiptSha256,
    prebuiltManifest: exp.prebuiltManifest,
    devComparisonReceiptRelPath: devRelArg,
    devComparisonReceiptSha256: dev.receiptSha256,
    devGateChecks: recheck.gateChecks,
    heldoutSeedPolicy:
      "Draw ONE unused 718xxxxx seed (not in excludedSeeds or Part A seeds) AFTER committing this freeze receipt. " +
      "If v2.1 N=100 >= 3/4 under pre-registered billing, seal primary receipt then draw a SECOND fresh unused 718xxxxx seed and repeat. " +
      "Report BOTH pre-registered billing and full unamortized build-cost sensitivity.",
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  const outPath = path.join(process.cwd(), M718_PROTOCOL_REL_PATH);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");
  console.log("FROZEN M718 PROTOCOL:", M718_PROTOCOL_REL_PATH, "sha=" + receipt.receiptSha256);
}

main();

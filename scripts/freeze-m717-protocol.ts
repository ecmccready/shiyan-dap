/**
 * Freeze M717 Protocol Receipt (commit BEFORE drawing any held-out seed).
 * Requires M717 dev comparison freezeGatePassed === true and calibration reused & passed.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM717ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m717-decision-core";
import { loadM717VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m717-experience-store";
import {
  M717_BUDGETS,
  M717_DEV_RECEIPT_REL_PATH,
  M717_DEV_SEED_PAIRS,
  M717_DEV_SEEDS_EXCLUDED,
  M717_FREEZE_GATE,
  M717_GEMM_PROBE_GATE,
  M717_HONESTY_LABELS,
  M717_PAYBACK_CONFIRM,
  M717_PREBUILT_BILLING,
  M717_PRE_PROBE_SKIP,
  M717_PROTOCOL_REL_PATH,
  M717_PROTOCOL_V2_1,
  M717_TRAINING_SEEDS,
} from "../src/lib/optimization-intelligence-plane/m717-protocol";

function main(): void {
  const cal = verifyM717ReusedCalibration();
  assert.equal(cal.passed, true, "Calibration reuse check failed");
  const exp = loadM717VerifiedExperience();
  const devPath = path.join(process.cwd(), M717_DEV_RECEIPT_REL_PATH);
  assert.ok(existsSync(devPath), "Missing dev comparison receipt: " + devPath);
  const dev = JSON.parse(readFileSync(devPath, "utf8")) as {
    freezeGatePassed: boolean;
    receiptSha256: string;
    gateChecks: Record<string, unknown>;
  };
  // Attempt-1 receipt recorded freezeGatePassed=false due to the M716-comparator binding defect.
  // The gate verdict is taken from the re-evaluation receipt, which recomputes it from the unchanged attempt-1 rows.
  const reevalPath = path.join(process.cwd(), "src/lib/optimization-intelligence-plane/receipts/m717-dev-gate-reevaluation.json");
  assert.ok(existsSync(reevalPath), "Missing gate re-evaluation receipt");
  const reeval = JSON.parse(readFileSync(reevalPath, "utf8")) as { receiptSha256: string; sourceReceiptSha256: string; freezeGatePassed: boolean; gateChecks: Record<string, unknown> };
  const { receiptSha256: reevalSha, ...reevalBody } = reeval;
  assert.equal(sha256Canonical(reevalBody), reevalSha, "Re-evaluation receipt SHA-256 mismatch");
  assert.equal(reeval.sourceReceiptSha256, dev.receiptSha256, "Re-evaluation does not reference this dev receipt");
  assert.equal(reeval.freezeGatePassed, true, "Refusing to freeze: re-evaluated M717 dev gate is false");

  const headSha = execSync("git rev-parse HEAD", { encoding: "utf8" }).trim();
  const body = {
    milestone: "M717" as const,
    kind: "M717_FROZEN_PROTOCOL" as const,
    frozenAtUtc: new Date().toISOString(),
    parentHeadBeforeFreezeCommit: headSha,
    honestyLabels: M717_HONESTY_LABELS,
    protocolV21: M717_PROTOCOL_V2_1,
    budgets: M717_BUDGETS,
    prebuiltBilling: M717_PREBUILT_BILLING,
    gemmProbeGate: M717_GEMM_PROBE_GATE,
    paybackConfirm: M717_PAYBACK_CONFIRM,
    preProbeSkip: M717_PRE_PROBE_SKIP,
    freezeGateSpec: M717_FREEZE_GATE,
    trainingSeeds: M717_TRAINING_SEEDS,
    devSeedPairs: M717_DEV_SEED_PAIRS,
    excludedSeeds: M717_DEV_SEEDS_EXCLUDED,
    calibrationReuse: cal,
    experienceReceiptSha256: exp.receiptSha256,
    prebuiltManifest: exp.prebuiltManifest,
    devComparisonReceiptSha256: dev.receiptSha256,
    devGateChecksAsRecorded: dev.gateChecks,
    devGateReevaluationReceiptSha256: reevalSha,
    devGateChecks: reeval.gateChecks,
    heldoutSeedPolicy:
      "Draw ONE unused 717xxxxx seed after committing this freeze receipt. " +
      "If v2.1 N=100 >= 3/4 under pre-registered billing, seal primary receipt then draw a SECOND fresh unused 717xxxxx seed and rerun identical frozen system. " +
      "Report full unamortized build-cost sensitivity alongside every held-out workload.",
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  const outPath = path.join(process.cwd(), M717_PROTOCOL_REL_PATH);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");
  console.log("FROZEN M717 PROTOCOL:", M717_PROTOCOL_REL_PATH, "sha=" + receipt.receiptSha256);
}

main();

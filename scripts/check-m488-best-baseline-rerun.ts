/**
 * Invariant check for the M488 best-available-baseline rerun.
 * Does not require a surviving win. Does not rewrite M488's sealed proof.
 *
 *   npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-m488-best-baseline-rerun.ts
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  CUSTOMER_SAVINGS_STATUS,
  GPU_TPU_STATUS,
  RERUN_CONTRACT,
  RERUN_ID,
  evaluateProtocolClaim,
  honestClaim,
  sha256Hex,
  sha256Json,
} from "../src/lib/m488-best-baseline-rerun/protocol";

const ROOT = process.cwd();
const RECEIPT_PATH = path.join(ROOT, "src/lib/m488-best-baseline-rerun/receipts/m488-best-baseline-rerun-receipt.json");

const M488_FILES = [
  "src/lib/aethel-asset/m488-accumulated-experience-advantage.ts",
  "scripts/check-m488-accumulated-experience-advantage.ts",
  "scripts/m488-arm-b-fresh-instance.ts",
] as const;

function main(): void {
  assert.equal(existsSync(RECEIPT_PATH), true, "sealed receipt must exist");
  const raw = JSON.parse(readFileSync(RECEIPT_PATH, "utf8")) as Record<string, unknown>;
  const claimed = raw.receiptSha256;
  const { receiptSha256: _ignored, ...body } = raw;
  void _ignored;
  assert.equal(typeof claimed, "string");
  assert.equal(claimed, sha256Json(body), "receipt seal");

  assert.equal(raw.rerunId, RERUN_ID);
  assert.equal(raw.contract, RERUN_CONTRACT);
  assert.equal(raw.gpuTpuStatus, GPU_TPU_STATUS);
  assert.equal(raw.customerSavingsStatus, CUSTOMER_SAVINGS_STATUS);
  assert.equal(raw.billingWritesEnabled, false);
  assert.equal(raw.autoBillingAllowed, false);
  assert.equal(raw.autoMergeAllowed, false);
  assert.equal(raw.freezeBeforeSeed, true);
  assert.equal(raw.substrate, "CPU_LIVE");

  const freeze = raw.freeze as { frozenAtIso: string; freezeBundleSha256: string };
  const seedDrawnAtIso = raw.seedDrawnAtIso as string;
  assert.equal(Date.parse(seedDrawnAtIso) >= Date.parse(freeze.frozenAtIso), true, "seed after freeze");

  const hashes = raw.m488SourceSha256 as Record<string, string>;
  for (const rel of M488_FILES) {
    assert.equal(hashes[rel], sha256Hex(readFileSync(path.join(ROOT, rel), "utf8")), "M488 source unchanged: " + rel);
  }

  const workloads = raw.workloads as Array<{
    workloadId: string;
    originalM488Id: string | null;
    overallVerdict: string;
    vsNative: { verdict: string };
    arms: { SHIYAN_EXPERIENCED: { strategyId: string }; BEST_NATIVE: { strategyId: string } };
  }>;
  assert.equal(workloads.length, 12, "six original sizes and six larger sizes");
  const originalIds = new Set(workloads.map((w) => w.originalM488Id));
  for (const id of [
    "m488-int-sort-win",
    "m488-int-matmul-win",
    "m488-int-gram-win",
    "m488-modp-convolution-win",
    "m488-modp-poly-square-win",
    "m488-int-matmul-ood-nonwin",
  ]) {
    assert.equal(originalIds.has(id), true, "missing original workload " + id);
  }
  for (const row of workloads) {
    assert.ok(["SURVIVES", "DOES_NOT_SURVIVE", "INCONCLUSIVE", "TIE"].includes(row.overallVerdict), row.workloadId);
    if (row.arms.SHIYAN_EXPERIENCED.strategyId === row.arms.BEST_NATIVE.strategyId) {
      assert.notEqual(row.overallVerdict, "SURVIVES", row.workloadId + " tie counted as win");
    }
  }
  const nonWins = raw.nonWinsRetained as string[];
  const expectedNonWins = workloads.filter((w) => w.overallVerdict !== "SURVIVES").map((w) => w.workloadId);
  assert.deepEqual(nonWins, expectedNonWins, "hidden non-win");

  const observation = raw.m488Observation as {
    accumulationChargedInArmBTotal: boolean;
    discardedAttemptCharged: boolean;
    armAAlwaysScalar: boolean;
  };
  assert.equal(observation.armAAlwaysScalar, true);
  assert.equal(observation.accumulationChargedInArmBTotal, false);
  assert.equal(observation.discardedAttemptCharged, false);

  const probes = [
    { ...honestClaim("weak"), weakBaseline: true },
    { ...honestClaim("learn"), excludedLearningCost: true },
    { ...honestClaim("tie"), tieCountedAsWin: true },
    { ...honestClaim("seed"), seedLeakage: true },
    { ...honestClaim("hide"), hiddenNonWin: true },
    { ...honestClaim("oracle"), oracleVerified: false },
    { ...honestClaim("discard"), unchargedDiscardedAttempt: true },
  ];
  for (const p of probes) assert.equal(evaluateProtocolClaim(p).accepted, false, p.claimId);
  assert.equal(evaluateProtocolClaim(honestClaim("ok")).accepted, true);

  const doc = readFileSync(path.join(ROOT, "docs/m488-best-baseline-rerun.md"), "utf8");
  assert.equal(doc.includes("70.42"), true);
  assert.equal(doc.includes("accumulationFullCostCpuMs"), true);
  assert.equal(doc.includes("NOT_AVAILABLE"), true);
  assert.equal(doc.includes("UNMEASURED_UNTIL_CUSTOMER_RUN"), true);

  const binaries = ["hw/m488-best-baseline-runner/trial", "hw/m488-best-baseline-runner/m488-best-baseline-trial"];
  for (const rel of binaries) assert.equal(existsSync(path.join(ROOT, rel)), false, "committed binary " + rel);

  console.log(
    JSON.stringify(
      {
        rerunId: RERUN_ID,
        status: "M488_BEST_BASELINE_RERUN_VERIFIED",
        receiptSha256: claimed,
        survivingWinCount: raw.survivingWinCount,
        heldOutSeed: raw.heldOutSeed,
      },
      null,
      2,
    ),
  );
}

main();

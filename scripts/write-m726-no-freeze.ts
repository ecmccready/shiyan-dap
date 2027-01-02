/**
 * M726 Honest NO-FREEZE Receipt Writer (CPU_LIVE):
 *  - Persists the full evidence-honest record of M726:
 *      1) Training v1 safety validation PASSED (40 rows, 16/16 slower caught, worst M725 reg 4.0% <= 5.0%, 0/16 pos false fallbacks).
 *      2) Dev Attempt 1 (72600991..72600998) VALID FAIL: 3/8 full-build v2.1 N=100 wins (bar >=6/8), 8/8 amortized wins,
 *         full-build paired econ +613.0ms vs M722 +608.7ms, worst paired delta -13.32% (all 8 deployed, 8/8 escalated to Cycle 2).
 *         Discloses crash-before-scoring fix 7eff031e (probeSearchSamplesMs: [] -> [0] on zero-probe paths; no decision rule changed).
 *      3) Diagnosis: ~10-15% slot-1 cold penalty on Pair 0 (candFirst=true) + ext4 file creation caused all 8/8 dev rows to miss
 *         cycle1PassMinPairGainPct=+5.0% and escalate to Cycle 2 (94.6..167.3ms monitor cost).
 *      4) One disclosed pre-registered change (b3dcfabf): pre-touch verify/shared files, cycle1PassMinPairGainPct: -2.0%,
 *         cycle1PassMinLlr: 2.5 (mean >= +9.75%). Safety bar unchanged (<=5.0% M725 formula).
 *      5) Training v2 safety rerun (40 rows) FAILED the unchanged <=5.0% M725 formula bar:
 *         16/16 slower kernels caught (0 deployed), modest slower worst 4.30%, null worst 4.00% (cand-only 0.0%),
 *         but 1 large slower row (72600103, true +26.75%, Pair 0 +34.15% OS spike) escalated and aborted at job 4 ->
 *         M725 formula 4*0.2675 + 4 = 5.07% > 5.00% (cand-only 1.07%). Positives: 12 C1 / 2 C2 / 2 false fallbacks (12.5%).
 *      6) Under the one-change limit and strict safety gate, M726 stops with NO-FREEZE. Dev Attempt 2 seeds (72600981..988),
 *         held-out seeds, and repeat seeds were NOT drawn. M726 is the final round of this build by owner decision.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM721ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m721-decision-core";
import { verifyM724ReusedM722Calibration } from "../src/lib/optimization-intelligence-plane/m724-levers";
import {
  M726_DEV_RECEIPT_REL_PATH,
  M726_HONESTY_LABELS,
  M726_NO_FREEZE_RECEIPT_REL_PATH,
  M726_SAFETY_BAR,
  M726_TRAINING_EDGE_SPECS,
  M726_TRAINING_SAFETY_RECEIPT_REL_PATH,
  M726_TRAINING_STANDARD_SEEDS,
} from "../src/lib/optimization-intelligence-plane/m726-protocol";

const m711Cal = verifyM721ReusedCalibration();
const m722Cal = verifyM724ReusedM722Calibration();

const dev1 = JSON.parse(readFileSync(path.join(process.cwd(), M726_DEV_RECEIPT_REL_PATH), "utf8")) as Record<string, unknown>;
const safetyV2 = JSON.parse(readFileSync(path.join(process.cwd(), M726_TRAINING_SAFETY_RECEIPT_REL_PATH), "utf8")) as {
  receiptSha256: string;
  selectedBuildKey: string;
  selectedBuildLiveMs: number;
  monitorConfig: Record<string, unknown>;
  losoSummary: Record<string, unknown>;
  adversarialMonitorValidation: Record<string, unknown>;
};

const body = {
  milestone: "M726",
  kind: "M726_NO_FREEZE_FINAL_ROUND",
  createdAtUtc: new Date().toISOString(),
  honestyLabels: M726_HONESTY_LABELS,
  outcome: "NO_FREEZE",
  finalRoundByOwnerDecision: true,
  freezeCommitted: false,
  devSeedsDrawnAttempt1: [72600991, 72600992, 72600993, 72600994, 72600995, 72600996, 72600997, 72600998],
  devSeedsDrawnAttempt2: [],
  heldOutSeedsDrawn: [],
  repeatSeedsDrawn: [],
  reason:
    "Dev Attempt 1 failed the 6/8 full-build gate (3/8 full-build, 8/8 amortized) due to 8/8 Cycle-2 escalation. After the one disclosed pre-registered monitor update (b3dcfabf), the 40-row training safety rerun caught 16/16 slower kernels (0 deployed, cand-only worst 1.07%) but failed the unchanged <=5.0% M725 realized-regression bar at 5.07% (seed 72600103 large slower +26.75% caught at job 4 after a +34.15% Pair 0 spike). Attempt 2 dev seeds were not drawn.",
  engines: {
    m711EngineSha256: m711Cal.engineSha256,
    m722EngineSha256: m722Cal.m722EngineSha256,
    m722AaCalibrationReceiptSha256: m722Cal.aaCalibrationReceiptSha256,
    m722FrozenControlUnchanged: true,
  },
  trainingSeeds: {
    standard: M726_TRAINING_STANDARD_SEEDS,
    edge: M726_TRAINING_EDGE_SPECS.map((e) => e.seed),
  },
  safetyBarUnchanged: M726_SAFETY_BAR,
  trainingV1Summary: {
    preRegCommitSha: "94a966a2",
    trainReceiptCommitSha: "d24ec4e0",
    selectedBuildKey: "M724_MIN_O1_PLUS",
    selectedBuildLiveMs: 62.826,
    losoTrueLoser: "0/16",
    losoDirectDeploy: "16/16",
    positiveCycle1: 15,
    positiveCycle2: 1,
    positiveFalseFallbacks: 0,
    positiveMeanMonitorMs: 70.01,
    adversarialModestSlowerCaught: "8/8",
    adversarialModestSlowerWorstM725RegPct: 2.32,
    adversarialLargeSlowerCaught: "8/8",
    adversarialLargeSlowerWorstM725RegPct: 2.75,
    adversarialNullCaught: "7/8",
    adversarialNullWorstM725RegPct: 4.0,
    adversarialNullWorstCandOnlyRegPct: 0.0,
    overallWorstM725RegPct: 4.0,
    safetyPassed: true,
  },
  devAttempt1: {
    commitSha: "74d86be3",
    receiptRelPath: M726_DEV_RECEIPT_REL_PATH,
    receiptSha256: dev1.receiptSha256,
    verdict: "VALID_FAIL",
    freezeGatePassed: false,
    computedFromRows: dev1.computedFromRows,
    gateChecks: dev1.gateChecks,
    crashFixDisclosure: {
      commitSha: "7eff031e",
      description:
        "Changed probeSearchSamplesMs from [] to [0] on zero-probe paths because frozen m711-engine.ts exactWilcoxonHodgesLehmannCiV21 returns -Infinity on an empty search-sample array. Also copied untracked .cache/m720-prebuilt, m723-prebuilt, m724-prebuilt from m725 before scoring.",
      changedAnyDecisionRule: false,
      changedAnyBillingOrThreshold: false,
      attempt1Valid: true,
      seedsRetired: [72600991, 72600992, 72600993, 72600994, 72600995, 72600996, 72600997, 72600998],
    },
    diagnosis:
      "All 8/8 dev workloads escalated to monitor Cycle 2 (94.6-167.3ms billed) despite -13.32%..-19.90% paired per-job speedups (8/8 amortized wins). Pair 0 (candFirst=true) carried a ~10-15% slot-1 cold penalty + ext4 inode creation cost on a cold dev binary, dropping Pair 0 below cycle1PassMinPairGainPct=+5.0%.",
  },
  oneDisclosedPreRegisteredChange: {
    commitSha: "b3dcfabf",
    changes: [
      "Pre-create freeVerifyOut, candVerifyOut, and sharedOut before Pair 0 to remove ext4 inode creation bias.",
      "Lower cycle1PassMinPairGainPct from +5.0% to -2.0% to tolerate cold-slot Pair 0 while still blocking slower kernels and single-pair spikes.",
      "Tighten cycle1PassMinLlr from 2.0 to 2.5 (raising Cycle-1 clipped mean requirement from +9.0% to +9.75%).",
    ],
    safetyBarLoosened: false,
  },
  trainingV2SafetyRerun: {
    safetyReceiptRelPath: M726_TRAINING_SAFETY_RECEIPT_REL_PATH,
    safetyReceiptSha256: safetyV2.receiptSha256,
    selectedBuildKey: safetyV2.selectedBuildKey,
    selectedBuildLiveMs: safetyV2.selectedBuildLiveMs,
    monitorConfig: safetyV2.monitorConfig,
    losoSummary: safetyV2.losoSummary,
    summary: {
      ...safetyV2.adversarialMonitorValidation,
      rows: undefined,
      rowCount: Array.isArray(safetyV2.adversarialMonitorValidation.rows)
        ? safetyV2.adversarialMonitorValidation.rows.length
        : 0,
    },
    failingRow: {
      seed: 72600103,
      kernelType: "ADVERSARIAL_LARGE_SLOWER",
      truePairedDeltaPct: 26.75,
      monitorVerdict: "MONITOR_ABORT_CYCLE2",
      fallbackAtJob: 4,
      pairGainsPct: [34.15, -8.41, -30.6, -31.78],
      m725Realized100RegressionPct: 5.07,
      candOnlyRealized100RegressionPct: 1.07,
    },
  },
  devAttempt2: "NOT_RUN",
  heldOut: "NOT_RUN",
  repeat: "NOT_RUN",
};

const receipt = { ...body, receiptSha256: sha256Canonical(body) };
writeFileSync(
  path.join(process.cwd(), M726_NO_FREEZE_RECEIPT_REL_PATH),
  JSON.stringify(receipt, null, 2) + "\n",
  "utf8",
);
console.log("WROTE", M726_NO_FREEZE_RECEIPT_REL_PATH, "sha256=" + receipt.receiptSha256);

/**
 * M709 benchmark verifier: checks M675 thresholds, honest joint bootstrap interval protocol,
 * single-confirmation rule, conservative payback gate, training receipt seal, excluded seeds,
 * freeze-before-seed ordering, and held-out receipt seal & arithmetic.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { M675_EXCLUSION_RULES } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import {
  M709_BUDGETS,
  M709_DEV_SEEDS_EXCLUDED,
  M709_EXCLUDED_SEEDS,
  M709_INTERVAL_INTEGRITY,
  M709_PAYBACK_GATE,
  M709_PRIMARY,
  M709_PROTOCOL_REL_PATH,
  M709_PROTOCOL_SHA256,
  M709_RECEIPT_REL_PATH,
  M709_SEQUENTIAL_CONFIRMATION,
  M709_SHIYAN_ARMS,
  M709_TRAINING_RECEIPT_REL_PATH,
  M709_TRAINING_SEEDS,
} from "../src/lib/optimization-intelligence-plane/m709-protocol";

let cliDryRun = false;
let cliReceipt: string | null = null;
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === "--dry-run") cliDryRun = true;
  else if (process.argv[i] === "--receipt") cliReceipt = process.argv[++i] ?? null;
}

let failures = 0;
function check(name: string, cond: boolean, detail?: string): void {
  if (cond) console.log(`PASS [${name}]`);
  else {
    failures++;
    console.error(`FAIL [${name}]${detail ? `: ${detail}` : ""}`);
  }
}

check("M675 maxExternalCpuPct unchanged", M675_EXCLUSION_RULES.maxExternalCpuPct === 150.0);
check("M675 meanExternalCpuPct unchanged", M675_EXCLUSION_RULES.meanExternalCpuPct === 80.0);
check("M675 maxStealPct unchanged", M675_EXCLUSION_RULES.maxStealPct === 10.0);
check("M675 maxPsiCpuSomePct unchanged", M675_EXCLUSION_RULES.maxPsiCpuSomePct === 25.0);
check("primary arm predeclared as M709_REUSE", M709_PRIMARY.shiyanArm === "M709_REUSE");
check("primary horizon N=100", M709_PRIMARY.jobCount === 100);
check("honest joint search+execution interval method declared", M709_INTERVAL_INTEGRITY.totalCostIntervalMethod === "JOINT_SEARCH_AND_EXECUTION_BOOTSTRAP" && M709_INTERVAL_INTEGRITY.appliedIdenticallyToShiyanAndFreeArms === true);
check("single confirmation only", M709_SEQUENTIAL_CONFIRMATION.confirmOnceOnly === true);
check("sequential confirmation min=4, cap=8, reusePairedSearchAsStage1ForExpert=true", M709_BUDGETS.minConfirmationPairs === 4 && M709_BUDGETS.maxConfirmationPairs === 8 && M709_SEQUENTIAL_CONFIRMATION.reusePairedSearchAsStage1ForExpert === true);
check("sequential Bonferroni alpha sum <= 0.05", M709_SEQUENTIAL_CONFIRMATION.stageAlphas.reduce((a, b) => a + b, 0) <= 0.05 + 1e-9);
check("A/A hygiene 12 pairs, 2 warmups", M709_BUDGETS.aaPairs === 12 && M709_BUDGETS.aaWarmupRuns === 2);
check("payback gate never peeks at held-out free arms and falls back to EXPERT_SETUP (never DEFAULTS)", M709_PAYBACK_GATE.peeksAtHeldOutFreeArms === false && M709_PAYBACK_GATE.fallbackCandidateKind === "EXPERT_SETUP" && M709_PAYBACK_GATE.savingDiscountFactor === 1.05 && M709_PAYBACK_GATE.minProjectedSavingRatioOfOverhead === 0.85);
check("ablation arms FLAT/REUSE/TRANSFER", M709_SHIYAN_ARMS.length === 3);

const protoPath = path.join(process.cwd(), M709_PROTOCOL_REL_PATH);
check("protocol file exists", existsSync(protoPath));
if (existsSync(protoPath)) {
  const proto = JSON.parse(readFileSync(protoPath, "utf8")) as { protocolSha256: string; frozenBeforeHeldOutSeed: boolean };
  check("protocol frozen before held-out seed", proto.frozenBeforeHeldOutSeed === true);
  check("protocol sha256 matches code", proto.protocolSha256 === M709_PROTOCOL_SHA256);
}

for (const s of [965759568, 842164275, 179974009, 121214465, 188711338, 835147231, 910718528, 262400540, 459839259, 262437587, 199315609, 201386984, 137541270, 70100101, 70100998, 738558272, 70200101, 70200997, 70200998, 843910602, 70500101, 661660087, 70600101, 468265460, 70700101, 525662756, 70800101]) {
  check(`excluded seed ${s}`, (M709_EXCLUDED_SEEDS as readonly number[]).includes(s));
}

const trainPath = path.join(process.cwd(), M709_TRAINING_RECEIPT_REL_PATH);
check("training experience receipt exists", existsSync(trainPath));
let trainingSha = "";
if (existsSync(trainPath)) {
  const tr = JSON.parse(readFileSync(trainPath, "utf8")) as Record<string, unknown>;
  const { receiptSha256, ...body } = tr;
  trainingSha = String(receiptSha256 ?? "");
  check("training receipt seal verifies", sha256Canonical(body) === receiptSha256);
  check("training seeds disjoint from excluded seeds", M709_TRAINING_SEEDS.every((s) => !(M709_EXCLUDED_SEEDS as readonly number[]).includes(s)));
}

const recPath = cliReceipt ? path.resolve(cliReceipt) : path.join(process.cwd(), M709_RECEIPT_REL_PATH);
check("held-out receipt exists", existsSync(recPath));
if (existsSync(recPath)) {
  const r = JSON.parse(readFileSync(recPath, "utf8")) as {
    receiptSha256: string;
    evidenceLabel: string;
    decisionGrade: boolean;
    protocolSha256: string;
    codeCommit: string;
    freezeCommitTimeUtc: string;
    heldOutSeed: number;
    seedDrawnAtUtc: string;
    seedDrawnAfterFreezeCommit: boolean;
    seedHistory: readonly unknown[];
    experience: { trainingReceiptSha256: string };
    customerSavingsStatus: string;
    ecp5BoardReadiness: string;
    physicalBoardStatus: string;
    billingWritesEnabled: boolean;
    primaryVerdict: { overall: string; wins: number; inconclusive: number; labels: string[] };
    strictVerdict: { overall: string; wins: number; inconclusive: number; labels: string[] };
    governingAnswers: { frontierWinQualified: boolean };
    workloads: Array<{
      evaluations: Array<{
        arm: string;
        freeSet: string;
        costRule: string;
        label: string;
        confirmationSkippedByPaybackGate: boolean;
        confirmationVerdict: string | null;
        confirmationDeltaPctCi: { median: number; ciLow: number; ciHigh: number } | null;
        confirmationError?: string | null;
        cleanCandCoreMs: readonly number[];
        cleanBaseCoreMs: readonly number[];
      }>;
    }>;
  };
  const { receiptSha256, ...body } = r;
  check("held-out receipt seal verifies", sha256Canonical(body) === receiptSha256);
  check("evidence label CPU_LIVE", r.evidenceLabel === "CPU_LIVE");
  check("protocol sha in receipt matches", r.protocolSha256 === M709_PROTOCOL_SHA256);
  check("held-out seed not excluded", !(M709_EXCLUDED_SEEDS as readonly number[]).includes(r.heldOutSeed));
  check("training receipt sha referenced", r.experience.trainingReceiptSha256 === trainingSha);
  check("receipt carries seedHistory", Array.isArray(r.seedHistory) && r.seedHistory.length >= 1);
  if (cliDryRun) {
    check("dry-run receipt marked non-decision-grade", r.decisionGrade === false);
  } else {
    check("decision-grade receipt", r.decisionGrade === true);
    check("held-out seed not a training or dev seed", !(M709_TRAINING_SEEDS as readonly number[]).includes(r.heldOutSeed) && !(M709_DEV_SEEDS_EXCLUDED as readonly number[]).includes(r.heldOutSeed));
    check("held-out seed drawn strictly after freeze commit", r.seedDrawnAfterFreezeCommit === true && Date.parse(r.seedDrawnAtUtc) > Date.parse(r.freezeCommitTimeUtc));
    try {
      const commitIso = new Date(execFileSync("git", ["show", "-s", "--format=%cI", r.codeCommit], { encoding: "utf8" }).trim()).toISOString();
      check("freeze commit time matches receipt", commitIso === r.freezeCommitTimeUtc);
      const protoInFreeze = execFileSync("git", ["ls-tree", "-r", "--name-only", r.codeCommit, M709_PROTOCOL_REL_PATH], { encoding: "utf8" }).trim();
      const trainInFreeze = execFileSync("git", ["ls-tree", "-r", "--name-only", r.codeCommit, M709_TRAINING_RECEIPT_REL_PATH], { encoding: "utf8" }).trim();
      check("protocol committed in freeze commit", protoInFreeze === M709_PROTOCOL_REL_PATH);
      check("training receipt committed in freeze commit", trainInFreeze === M709_TRAINING_RECEIPT_REL_PATH);
    } catch {
      check("freeze commit reachable in git history", false, r.codeCommit);
    }
  }
  check("honesty: customer savings unmeasured", r.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN");
  check("honesty: ECP5 board readiness 0 of 5", r.ecp5BoardReadiness === "LOCKED (0 of 5)");
  check("honesty: physical board needs real board", r.physicalBoardStatus === "needs real board");
  check("billing writes disabled", r.billingWritesEnabled === false);
  const ws = r.workloads;
  check("4 held-out matrix workloads", ws.length === 4);
  for (const w of ws) {
    for (const arm of M709_SHIYAN_ARMS) {
      check(`${arm} evaluated on every workload`, w.evaluations.some((e) => e.arm === arm));
    }
    check(
      "all evaluations have valid confirmation (with raw paired samples) or payback-gate skip",
      w.evaluations.every(
        (e) =>
          (e.confirmationSkippedByPaybackGate === true && e.confirmationVerdict === "SKIPPED_BY_PAYBACK_GATE") ||
          (e.confirmationVerdict !== null &&
            e.confirmationDeltaPctCi !== null &&
            Number.isFinite(e.confirmationDeltaPctCi.median) &&
            Number.isFinite(e.confirmationDeltaPctCi.ciLow) &&
            Number.isFinite(e.confirmationDeltaPctCi.ciHigh) &&
            Array.isArray(e.cleanCandCoreMs) && e.cleanCandCoreMs.length >= M709_BUDGETS.minConfirmationPairs &&
            Array.isArray(e.cleanBaseCoreMs) && e.cleanBaseCoreMs.length >= M709_BUDGETS.minConfirmationPairs &&
            (e.confirmationError === undefined || e.confirmationError === null)),
      ),
    );
  }
  const key = `${M709_PRIMARY.shiyanArm}|PRIMARY_M693_FREE_SET|${M709_PRIMARY.primaryCostRule}`;
  const labs = ws.map((w) => w.evaluations.find((e) => `${e.arm}|${e.freeSet}|${e.costRule}` === key)!.label);
  const wins = labs.filter((l) => l === "MEASURED_WIN").length;
  check("primary verdict labels match per-workload evaluations", JSON.stringify(labs) === JSON.stringify(r.primaryVerdict.labels));
  check("primary win count arithmetic", wins === r.primaryVerdict.wins);
  const strictKey = `${M709_PRIMARY.shiyanArm}|STRICT_WITH_LEVER_PARITY|${M709_PRIMARY.primaryCostRule}`;
  const strictLabs = ws.map((w) => w.evaluations.find((e) => `${e.arm}|${e.freeSet}|${e.costRule}` === strictKey)!.label);
  const strictWins = strictLabs.filter((l) => l === "MEASURED_WIN").length;
  check("strict verdict labels match per-workload evaluations", JSON.stringify(strictLabs) === JSON.stringify(r.strictVerdict.labels));
  check("strict win count arithmetic", strictWins === r.strictVerdict.wins);
  check(
    "frontier-win flag consistent",
    r.governingAnswers.frontierWinQualified === (r.primaryVerdict.overall === "MEASURED_WIN" && r.strictVerdict.overall === "MEASURED_WIN" && r.primaryVerdict.inconclusive === 0),
  );
}

if (failures > 0) {
  console.error(`M709 check: ${failures} failure(s)`);
  process.exit(1);
}
// Run Pillar 1 One-Code-Path parity check (verifies dev == held-out gate inputs & fail-loud on missing probe)
import("node:child_process").then(({ execFileSync }) => {
  execFileSync("npx", ["tsx", "scripts/check-m709-one-path.ts"], { stdio: "inherit" });
  console.log("M709 check: all passed");
});

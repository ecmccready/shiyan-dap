/**
 * CI-safe check for M697 matrix-kernel search slice: frozen protocol, seed history,
 * sealed training receipt, sealed held-out receipt, freeze-before-seed ordering,
 * honesty labels, and verdict arithmetic.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { M675_EXCLUSION_RULES } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import {
  M697_DECISION_SEED,
  M697_DECISION_SEED_ORIGINAL_FREEZE_COMMIT,
  M697_DECISION_SEED_ORIGINAL_FREEZE_TIME_UTC,
  M697_DEV_SEEDS_EXCLUDED,
  M697_EXCLUDED_SEEDS,
  M697_PRIMARY,
  M697_PROTOCOL_REL_PATH,
  M697_PROTOCOL_SHA256,
  M697_RECEIPT_REL_PATH,
  M697_SEED_HISTORY,
  M697_SHIYAN_ARMS,
  M697_TRAINING_RECEIPT_REL_PATH,
  M697_TRAINING_SEEDS,
  type M697SeedHistoryEntry,
} from "../src/lib/optimization-intelligence-plane/m697-protocol";

let cliReceipt: string | null = null;
let cliDryRun = false;
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === "--dry-run") cliDryRun = true;
  else if (process.argv[i] === "--receipt") cliReceipt = process.argv[++i] ?? null;
  else throw new Error(`Unknown argument: ${process.argv[i]}`);
}

let failures = 0;
function check(name: string, ok: boolean, detail?: string): void {
  if (ok) console.log(`PASS [${name}]`);
  else {
    failures += 1;
    console.error(`FAIL [${name}]${detail ? `: ${detail}` : ""}`);
  }
}
function tryGit(args: string[]): string | null {
  try {
    return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
}
function sealOk(doc: Record<string, unknown>): boolean {
  const { receiptSha256, ...body } = doc;
  return typeof receiptSha256 === "string" && sha256Canonical(body) === receiptSha256;
}

// 1. M675 thresholds unchanged
check("M675 maxExternalCpuPct unchanged", M675_EXCLUSION_RULES.maxExternalCpuPct === 150.0);
check("M675 meanExternalCpuPct unchanged", M675_EXCLUSION_RULES.meanExternalCpuPct === 80.0);
check("M675 maxStealPct unchanged", M675_EXCLUSION_RULES.maxStealPct === 10.0);
check("M675 maxPsiCpuSomePct unchanged", M675_EXCLUSION_RULES.maxPsiCpuSomePct === 25.0);
check("primary arm predeclared as M697_REUSE", M697_PRIMARY.shiyanArm === "M697_REUSE");
check("primary horizon N=100", M697_PRIMARY.jobCount === 100);
check("ablation arms FLAT/REUSE/TRANSFER", ["M697_REUSE", "M697_FLAT", "M697_TRANSFER"].every((a) => (M697_SHIYAN_ARMS as readonly string[]).includes(a)));

// 2. Frozen protocol & seed history
const protoPath = path.join(process.cwd(), M697_PROTOCOL_REL_PATH);
check("protocol file exists", existsSync(protoPath));
const proto = existsSync(protoPath)
  ? (JSON.parse(readFileSync(protoPath, "utf8")) as {
      frozenBeforeHeldOutSeed?: boolean;
      protocolSha256?: string;
      decisionSeed?: number;
      excludedSeeds?: number[];
      seedHistory?: M697SeedHistoryEntry[];
    })
  : {};
check("protocol frozen before held-out seed", proto.frozenBeforeHeldOutSeed === true);
check("protocol sha256 matches code", proto.protocolSha256 === M697_PROTOCOL_SHA256, `${proto.protocolSha256} vs ${M697_PROTOCOL_SHA256}`);
check("decision seed pre-registered as 459839259", M697_DECISION_SEED === 459839259 && proto.decisionSeed === 459839259);
check(
  "decision seed 459839259 not in excludedSeeds",
  !(M697_EXCLUDED_SEEDS as readonly number[]).includes(459839259) && !(proto.excludedSeeds ?? []).includes(459839259),
);
for (const s of [965759568, 842164275, 179974009, 121214465, 188711338, 835147231, 910718528, 262400540, 262437587]) {
  check(`excluded seed ${s}`, (M697_EXCLUDED_SEEDS as readonly number[]).includes(s) && (proto.excludedSeeds ?? []).includes(s));
}
const hist = proto.seedHistory ?? [];
check("seedHistory has all 5 M697 seeds", hist.length === 5 && M697_SEED_HISTORY.length === 5);
for (const expected of [
  { seed: 835147231, freezeCommit: "ca5e8cce", status: "crashed_before_arm_results" },
  { seed: 910718528, freezeCommit: "74779677", status: "crashed_before_arm_results" },
  { seed: 262400540, freezeCommit: "761eb513", status: "crashed_before_arm_results" },
  { seed: 459839259, freezeCommit: "4e0fcb68", status: "completed_broken_confirmation_preregistered_for_rerun" },
  { seed: 262437587, freezeCommit: "85c0a222", status: "drawn_and_abandoned" },
]) {
  const row = hist.find((h) => h.seed === expected.seed);
  check(
    `seedHistory entry ${expected.seed}`,
    row !== undefined && row.freezeCommit === expected.freezeCommit && row.status === expected.status,
  );
}
const row459 = hist.find((h) => h.seed === 459839259);
check(
  "seedHistory records broken-confirmation sha256 for 459839259",
  row459?.sealedReceiptSha256 === "3140b7a9cf03597ed8697b13536d93f1d4d60a164bc09787b1595260329a07e7",
);

// 3. Training receipt
const trainPath = path.join(process.cwd(), M697_TRAINING_RECEIPT_REL_PATH);
check("training experience receipt exists", existsSync(trainPath));
let trainingSha: string | null = null;
if (existsSync(trainPath)) {
  const t = JSON.parse(readFileSync(trainPath, "utf8")) as Record<string, unknown> & { receiptSha256?: string };
  trainingSha = t.receiptSha256 ?? null;
  check("training receipt seal verifies", sealOk(t));
  check("training seeds disjoint from excluded seeds", M697_TRAINING_SEEDS.every((s) => !(M697_EXCLUDED_SEEDS as readonly number[]).includes(s)));
}

// 4. Held-out (or dry-run) receipt
const recPath = cliReceipt ? path.resolve(cliReceipt) : path.join(process.cwd(), M697_RECEIPT_REL_PATH);
check("held-out receipt exists", existsSync(recPath));
if (existsSync(recPath)) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const r = JSON.parse(readFileSync(recPath, "utf8")) as any;
  check("held-out receipt seal verifies", sealOk(r));
  check("evidence label CPU_LIVE", r.evidenceLabel === "CPU_LIVE");
  check("protocol sha in receipt matches", r.protocolSha256 === M697_PROTOCOL_SHA256);
  check("held-out seed not excluded", !(M697_EXCLUDED_SEEDS as readonly number[]).includes(r.heldOutSeed));
  check("training receipt sha referenced", trainingSha !== null && r.experience?.trainingReceiptSha256 === trainingSha);
  check("receipt carries full seedHistory", JSON.stringify(r.seedHistory) === JSON.stringify(M697_SEED_HISTORY));

  if (cliDryRun) {
    check("dry-run receipt marked non-decision-grade", r.decisionGrade === false);
  } else {
    check("decision-grade receipt", r.decisionGrade === true);
    check("receipt uses pre-registered decision seed 459839259", r.heldOutSeed === M697_DECISION_SEED && r.preRegisteredDecisionSeed === true);
    check(
      "held-out seed not a training or dev seed",
      !(M697_TRAINING_SEEDS as readonly number[]).includes(r.heldOutSeed) && !(M697_DEV_SEEDS_EXCLUDED as readonly number[]).includes(r.heldOutSeed),
    );
    check(
      "original seed drawn after original freeze commit 4e0fcb68",
      r.originalFreezeCommit === M697_DECISION_SEED_ORIGINAL_FREEZE_COMMIT &&
        r.originalFreezeCommitTimeUtc === M697_DECISION_SEED_ORIGINAL_FREEZE_TIME_UTC &&
        Date.parse(r.seedDrawnAtUtc) > Date.parse(r.originalFreezeCommitTimeUtc) &&
        r.seedDrawnAfterOriginalFreezeCommit === true,
    );
    check("rerun started strictly after final freeze commit time", Date.parse(r.runStartedAtUtc) > Date.parse(r.freezeCommitTimeUtc));
    const commitTime = tryGit(["show", "-s", "--format=%cI", r.codeCommit]);
    if (commitTime === null) console.log(`SKIP [freeze commit present in git history] (commit ${r.codeCommit} not in this clone)`);
    else {
      check("freeze commit time matches receipt", Date.parse(commitTime) === Date.parse(r.freezeCommitTimeUtc), `${commitTime} vs ${r.freezeCommitTimeUtc}`);
      const frozenProto = tryGit(["show", `${r.codeCommit}:${M697_PROTOCOL_REL_PATH}`]);
      check("protocol committed in freeze commit", frozenProto !== null && (JSON.parse(frozenProto) as { protocolSha256?: string }).protocolSha256 === M697_PROTOCOL_SHA256);
      const frozenTrain = tryGit(["show", `${r.codeCommit}:${M697_TRAINING_RECEIPT_REL_PATH}`]);
      check("training receipt committed in freeze commit", frozenTrain !== null && (JSON.parse(frozenTrain) as { receiptSha256?: string }).receiptSha256 === trainingSha);
    }
  }

  check("honesty: customer savings unmeasured", r.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN");
  check("honesty: ECP5 board readiness 0 of 5", String(r.ecp5BoardReadiness).includes("0 of 5"));
  check("honesty: physical board needs real board", r.physicalBoardStatus === "needs real board");
  check("billing writes disabled", r.billingWritesEnabled === false);
  const ws = r.workloads as Array<{
    family: string;
    evaluations: Array<{
      arm: string;
      freeSet: string;
      costRule: string;
      label: string;
      confirmationVerdict: string | null;
      confirmationDeltaPctCi: { median: number; ciLow: number; ciHigh: number } | null;
      confirmationError?: string | null;
    }>;
  }>;
  check("4 held-out matrix workloads", ws.length === 4 && ws.every((w) => w.family === "small_matrix_kernel"));
  for (const w of ws) {
    for (const arm of M697_SHIYAN_ARMS) check(`${arm} evaluated on every workload`, w.evaluations.some((e) => e.arm === arm));
    check(
      "all evaluations have non-null confirmation verdict and CI without error",
      w.evaluations.every(
        (e) =>
          e.confirmationVerdict !== null &&
          e.confirmationDeltaPctCi !== null &&
          Number.isFinite(e.confirmationDeltaPctCi.median) &&
          Number.isFinite(e.confirmationDeltaPctCi.ciLow) &&
          Number.isFinite(e.confirmationDeltaPctCi.ciHigh) &&
          (e.confirmationError === undefined || e.confirmationError === null),
      ),
    );
  }
  const key = `${M697_PRIMARY.shiyanArm}|PRIMARY_M693_FREE_SET|${M697_PRIMARY.primaryCostRule}`;
  const labs = ws.map((w) => w.evaluations.find((e) => `${e.arm}|${e.freeSet}|${e.costRule}` === key)!.label);
  const wins = labs.filter((l) => l === "MEASURED_WIN").length;
  check("primary verdict labels match per-workload evaluations", JSON.stringify(labs) === JSON.stringify(r.primaryVerdict.labels));
  check("primary win count arithmetic", wins === r.primaryVerdict.wins);
  const strictKey = `${M697_PRIMARY.shiyanArm}|STRICT_WITH_LEVER_PARITY|${M697_PRIMARY.primaryCostRule}`;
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
  console.error(`M697 check: ${failures} failure(s)`);
  process.exit(1);
}
console.log("M697 check: all passed");

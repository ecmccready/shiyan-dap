/**
 * CI-safe check for M701 matrix-win slice: frozen protocol, excluded seeds, sequential
 * alpha-spending + billed warmup validity, payback gate declaration, sealed training receipt,
 * sealed held-out receipt, freeze-before-seed ordering, honesty labels, and verdict arithmetic.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { M675_EXCLUSION_RULES } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import {
  M701_BUDGETS,
  M701_DEV_SEEDS_EXCLUDED,
  M701_EXCLUDED_SEEDS,
  M701_PAYBACK_GATE,
  M701_PRIMARY,
  M701_PROTOCOL_REL_PATH,
  M701_PROTOCOL_SHA256,
  M701_RECEIPT_REL_PATH,
  M701_SEQUENTIAL_CONFIRMATION,
  M701_SHIYAN_ARMS,
  M701_TRAINING_RECEIPT_REL_PATH,
  M701_TRAINING_SEEDS,
} from "../src/lib/optimization-intelligence-plane/m701-protocol";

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

check("M675 maxExternalCpuPct unchanged", M675_EXCLUSION_RULES.maxExternalCpuPct === 150.0);
check("M675 meanExternalCpuPct unchanged", M675_EXCLUSION_RULES.meanExternalCpuPct === 80.0);
check("M675 maxStealPct unchanged", M675_EXCLUSION_RULES.maxStealPct === 10.0);
check("M675 maxPsiCpuSomePct unchanged", M675_EXCLUSION_RULES.maxPsiCpuSomePct === 25.0);
check("primary arm predeclared as M701_REUSE", M701_PRIMARY.shiyanArm === "M701_REUSE");
check("primary horizon N=100", M701_PRIMARY.jobCount === 100);
check("sequential confirmation min=3, cap=8, billedWarmup=1", M701_BUDGETS.minConfirmationPairs === 3 && M701_BUDGETS.maxConfirmationPairs === 8 && M701_SEQUENTIAL_CONFIRMATION.billedWarmupPairs === 1);
const alphaSum = M701_SEQUENTIAL_CONFIRMATION.stageAlphas.reduce((a, b) => a + b, 0);
check("sequential Bonferroni alpha sum <= 0.05", Math.abs(alphaSum - 0.05) < 1e-9, `sum=${alphaSum}`);
check("payback gate never peeks at held-out free arms", M701_PAYBACK_GATE.peeksAtHeldOutFreeArms === false);
check("ablation arms FLAT/REUSE/TRANSFER", ["M701_REUSE", "M701_FLAT", "M701_TRANSFER"].every((a) => (M701_SHIYAN_ARMS as readonly string[]).includes(a)));

const protoPath = path.join(process.cwd(), M701_PROTOCOL_REL_PATH);
check("protocol file exists", existsSync(protoPath));
const proto = existsSync(protoPath)
  ? (JSON.parse(readFileSync(protoPath, "utf8")) as {
      frozenBeforeHeldOutSeed?: boolean;
      protocolSha256?: string;
      excludedSeeds?: number[];
    })
  : {};
check("protocol frozen before held-out seed", proto.frozenBeforeHeldOutSeed === true);
check("protocol sha256 matches code", proto.protocolSha256 === M701_PROTOCOL_SHA256, `${proto.protocolSha256} vs ${M701_PROTOCOL_SHA256}`);
for (const s of [
  965759568, 842164275, 179974009, 121214465, 188711338, 835147231, 910718528, 262400540,
  459839259, 262437587, 199315609, 201386984, 137541270, 69700998, 69700999, 69800998, 69800999,
  69800101, 69900998, 70000101, 70000901, 70000998, 70000999,
]) {
  check(`excluded seed ${s}`, M701_EXCLUDED_SEEDS.includes(s) && (proto.excludedSeeds ?? []).includes(s));
}

const trainPath = path.join(process.cwd(), M701_TRAINING_RECEIPT_REL_PATH);
check("training experience receipt exists", existsSync(trainPath));
let trainingSha: string | null = null;
if (existsSync(trainPath)) {
  const t = JSON.parse(readFileSync(trainPath, "utf8")) as Record<string, unknown> & { receiptSha256?: string };
  trainingSha = t.receiptSha256 ?? null;
  check("training receipt seal verifies", sealOk(t));
  check("training seeds disjoint from excluded seeds", M701_TRAINING_SEEDS.every((s) => !M701_EXCLUDED_SEEDS.includes(s)));
}

const recPath = cliReceipt ? path.resolve(cliReceipt) : path.join(process.cwd(), M701_RECEIPT_REL_PATH);
check("held-out receipt exists", existsSync(recPath));
if (existsSync(recPath)) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const r = JSON.parse(readFileSync(recPath, "utf8")) as any;
  check("held-out receipt seal verifies", sealOk(r));
  check("evidence label CPU_LIVE", r.evidenceLabel === "CPU_LIVE");
  check("protocol sha in receipt matches", r.protocolSha256 === M701_PROTOCOL_SHA256);
  check("held-out seed not excluded", !M701_EXCLUDED_SEEDS.includes(r.heldOutSeed));
  check("training receipt sha referenced", trainingSha !== null && r.experience?.trainingReceiptSha256 === trainingSha);
  check("receipt carries seedHistory", Array.isArray(r.seedHistory) && r.seedHistory.length >= 1);

  if (cliDryRun) {
    check("dry-run receipt marked non-decision-grade", r.decisionGrade === false);
  } else {
    check("decision-grade receipt", r.decisionGrade === true);
    check(
      "held-out seed not a training or dev seed",
      !(M701_TRAINING_SEEDS as readonly number[]).includes(r.heldOutSeed) && !(M701_DEV_SEEDS_EXCLUDED as readonly number[]).includes(r.heldOutSeed),
    );
    check(
      "held-out seed drawn strictly after freeze commit",
      r.seedDrawnAfterFreezeCommit === true && Date.parse(r.seedDrawnAtUtc) > Date.parse(r.freezeCommitTimeUtc),
    );
    const commitTime = tryGit(["show", "-s", "--format=%cI", r.codeCommit]);
    if (commitTime === null) console.log(`SKIP [freeze commit present in git history] (commit ${r.codeCommit} not in this clone)`);
    else {
      check("freeze commit time matches receipt", Date.parse(commitTime) === Date.parse(r.freezeCommitTimeUtc), `${commitTime} vs ${r.freezeCommitTimeUtc}`);
      const frozenProto = tryGit(["show", `${r.codeCommit}:${M701_PROTOCOL_REL_PATH}`]);
      check("protocol committed in freeze commit", frozenProto !== null && (JSON.parse(frozenProto) as { protocolSha256?: string }).protocolSha256 === M701_PROTOCOL_SHA256);
      const frozenTrain = tryGit(["show", `${r.codeCommit}:${M701_TRAINING_RECEIPT_REL_PATH}`]);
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
      confirmationSkippedByPaybackGate?: boolean;
      confirmationVerdict: string | null;
      confirmationDeltaPctCi: { median: number; ciLow: number; ciHigh: number } | null;
      confirmationError?: string | null;
    }>;
  }>;
  check("4 held-out matrix workloads", ws.length === 4 && ws.every((w) => w.family === "small_matrix_kernel"));
  for (const w of ws) {
    for (const arm of M701_SHIYAN_ARMS) check(`${arm} evaluated on every workload`, w.evaluations.some((e) => e.arm === arm));
    check(
      "all evaluations have valid confirmation or payback-gate skip without error",
      w.evaluations.every(
        (e) =>
          (e.confirmationSkippedByPaybackGate === true && e.confirmationVerdict === "SKIPPED_BY_PAYBACK_GATE") ||
          (e.confirmationVerdict !== null &&
            e.confirmationDeltaPctCi !== null &&
            Number.isFinite(e.confirmationDeltaPctCi.median) &&
            Number.isFinite(e.confirmationDeltaPctCi.ciLow) &&
            Number.isFinite(e.confirmationDeltaPctCi.ciHigh) &&
            (e.confirmationError === undefined || e.confirmationError === null)),
      ),
    );
  }
  const key = `${M701_PRIMARY.shiyanArm}|PRIMARY_M693_FREE_SET|${M701_PRIMARY.primaryCostRule}`;
  const labs = ws.map((w) => w.evaluations.find((e) => `${e.arm}|${e.freeSet}|${e.costRule}` === key)!.label);
  const wins = labs.filter((l) => l === "MEASURED_WIN").length;
  check("primary verdict labels match per-workload evaluations", JSON.stringify(labs) === JSON.stringify(r.primaryVerdict.labels));
  check("primary win count arithmetic", wins === r.primaryVerdict.wins);
  const strictKey = `${M701_PRIMARY.shiyanArm}|STRICT_WITH_LEVER_PARITY|${M701_PRIMARY.primaryCostRule}`;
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
  console.error(`M701 check: ${failures} failure(s)`);
  process.exit(1);
}
console.log("M701 check: all passed");

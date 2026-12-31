/**
 * CI-safe check for the M695 shared verified experience slice: frozen protocol, sealed training experience receipt,
 * sealed held-out receipt, freeze-before-seed ordering, honesty labels, and verdict arithmetic. Never runs live benchmarks.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { M675_EXCLUSION_RULES } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import {
  M695_EXCLUDED_SEEDS,
  M695_PRIMARY,
  M695_PROTOCOL_REL_PATH,
  M695_PROTOCOL_SHA256,
  M695_RECEIPT_REL_PATH,
  M695_SHIYAN_ARMS,
  M695_TRAINING_RECEIPT_REL_PATH,
  M695_TRAINING_SEEDS,
} from "../src/lib/optimization-intelligence-plane/m695-protocol";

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

// 1. M675 thresholds and the M693 A/A gate are not loosened
check("M675 maxExternalCpuPct unchanged", M675_EXCLUSION_RULES.maxExternalCpuPct === 150.0);
check("M675 meanExternalCpuPct unchanged", M675_EXCLUSION_RULES.meanExternalCpuPct === 80.0);
check("M675 maxStealPct unchanged", M675_EXCLUSION_RULES.maxStealPct === 10.0);
check("M675 maxPsiCpuSomePct unchanged", M675_EXCLUSION_RULES.maxPsiCpuSomePct === 25.0);
check("primary arm predeclared as M695_REUSE", M695_PRIMARY.shiyanArm === "M695_REUSE");
check("primary horizon N=100", M695_PRIMARY.jobCount === 100);
check("ablation arms FLAT/REUSE/TRANSFER", ["M695_REUSE", "M695_FLAT", "M695_TRANSFER"].every((a) => (M695_SHIYAN_ARMS as readonly string[]).includes(a)));

// 2. Frozen protocol
const protoPath = path.join(process.cwd(), M695_PROTOCOL_REL_PATH);
check("protocol file exists", existsSync(protoPath));
const proto = existsSync(protoPath) ? (JSON.parse(readFileSync(protoPath, "utf8")) as { frozenBeforeHeldOutSeed?: boolean; frozenAtUtc?: string; protocolSha256?: string; excludedSeeds?: number[] }) : {};
check("protocol frozen before held-out seed", proto.frozenBeforeHeldOutSeed === true);
check("protocol sha256 matches code", proto.protocolSha256 === M695_PROTOCOL_SHA256, `${proto.protocolSha256} vs ${M695_PROTOCOL_SHA256}`);
for (const s of [965759568, 842164275, 179974009, 121214465]) check(`excluded seed ${s}`, (M695_EXCLUDED_SEEDS as readonly number[]).includes(s) && (proto.excludedSeeds ?? []).includes(s));

// 3. Training experience receipt
const trainPath = path.join(process.cwd(), M695_TRAINING_RECEIPT_REL_PATH);
check("training experience receipt exists", existsSync(trainPath));
let trainingSha: string | null = null;
if (existsSync(trainPath)) {
  const t = JSON.parse(readFileSync(trainPath, "utf8")) as Record<string, unknown> & { receiptSha256?: string; costs?: Record<string, number>; seeds?: number[] };
  trainingSha = t.receiptSha256 ?? null;
  check("training receipt seal verifies", sealOk(t));
  check("training seeds disjoint from excluded seeds", M695_TRAINING_SEEDS.every((s) => !(M695_EXCLUDED_SEEDS as readonly number[]).includes(s)));
}

// 4. Held-out receipt
const recPath = path.join(process.cwd(), M695_RECEIPT_REL_PATH);
check("held-out receipt exists", existsSync(recPath));
if (existsSync(recPath)) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const r = JSON.parse(readFileSync(recPath, "utf8")) as any;
  check("held-out receipt seal verifies", sealOk(r));
  check("evidence label CPU_LIVE", r.evidenceLabel === "CPU_LIVE");
  check("protocol sha in receipt matches", r.protocolSha256 === M695_PROTOCOL_SHA256);
  check("held-out seed not excluded", !(M695_EXCLUDED_SEEDS as readonly number[]).includes(r.heldOutSeed));
  check("held-out seed not a training seed", !(M695_TRAINING_SEEDS as readonly number[]).includes(r.heldOutSeed));
  check("seed drawn after freeze commit time", Date.parse(r.seedDrawnAtUtc) > Date.parse(r.freezeCommitTimeUtc) && r.seedDrawnAfterFreezeCommit === true);
  check("training receipt sha referenced", trainingSha !== null && r.experience?.trainingReceiptSha256 === trainingSha);
  const commitTime = tryGit(["show", "-s", "--format=%cI", r.codeCommit]);
  if (commitTime === null) console.log(`SKIP [freeze commit present in git history] (commit ${r.codeCommit} not in this clone)`);
  else {
    check("freeze commit time matches receipt", Date.parse(commitTime) === Date.parse(r.freezeCommitTimeUtc), `${commitTime} vs ${r.freezeCommitTimeUtc}`);
    const frozenProto = tryGit(["show", `${r.codeCommit}:${M695_PROTOCOL_REL_PATH}`]);
    check("protocol committed in freeze commit", frozenProto !== null && (JSON.parse(frozenProto) as { protocolSha256?: string }).protocolSha256 === M695_PROTOCOL_SHA256);
    const frozenTrain = tryGit(["show", `${r.codeCommit}:${M695_TRAINING_RECEIPT_REL_PATH}`]);
    check("training receipt committed in freeze commit", frozenTrain !== null && (JSON.parse(frozenTrain) as { receiptSha256?: string }).receiptSha256 === trainingSha);
  }
  check("honesty: customer savings unmeasured", r.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN");
  check("honesty: ECP5 board readiness 0 of 5", String(r.ecp5BoardReadiness).includes("0 of 5"));
  check("honesty: physical board needs real board", r.physicalBoardStatus === "needs real board");
  check("billing writes disabled", r.billingWritesEnabled === false);
  const ws = r.workloads as Array<{ family: string; evaluations: Array<{ arm: string; freeSet: string; costRule: string; label: string }> }>;
  check("7 held-out workloads (4 matrix + 3 LLM)", ws.length === 7 && ws.filter((w) => w.family === "small_matrix_kernel").length === 4);
  for (const w of ws) for (const arm of M695_SHIYAN_ARMS) check(`${arm} evaluated on every workload`, w.evaluations.some((e) => e.arm === arm));
  // verdict arithmetic
  const key = `${M695_PRIMARY.shiyanArm}|PRIMARY_M693_FREE_SET|${M695_PRIMARY.primaryCostRule}`;
  const labs = ws.map((w) => w.evaluations.find((e) => `${e.arm}|${e.freeSet}|${e.costRule}` === key)!.label);
  const wins = labs.filter((l) => l === "MEASURED_WIN").length;
  check("primary verdict labels match per-workload evaluations", JSON.stringify(labs) === JSON.stringify(r.primaryVerdict.labels));
  check("primary win count arithmetic", wins === r.primaryVerdict.wins);
  check(
    "frontier-win flag consistent",
    r.governingAnswers.frontierWinQualified === (r.primaryVerdict.overall === "MEASURED_WIN" && r.strictVerdict.overall === "MEASURED_WIN" && r.primaryVerdict.inconclusive === 0),
  );
}

if (failures > 0) {
  console.error(`M695 check: ${failures} failure(s)`);
  process.exit(1);
}
console.log("M695 check: all passed");

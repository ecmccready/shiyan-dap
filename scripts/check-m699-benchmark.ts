/**
 * CI / offline verification gate for M699 CPU LLM Inference Structural Search.
 * Validates protocol hash, training receipt, held-out receipt integrity, seed hygiene,
 * A/A checks, non-null confirmation verdicts, and evidence-honesty labels.
 * Never runs the benchmark.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import {
  M699_EXCLUDED_SEEDS,
  M699_MILESTONE,
  M699_PRIMARY,
  M699_PROTOCOL_REL_PATH,
  M699_PROTOCOL_SHA256,
  M699_RECEIPT_REL_PATH,
  M699_TRAINING_RECEIPT_REL_PATH,
  M699_WORKLOAD_SCOPE,
} from "../src/lib/optimization-intelligence-plane/m699-protocol";

let passed = 0;
let failed = 0;

function check(name: string, cond: boolean, detail = ""): void {
  if (cond) {
    passed++;
  } else {
    failed++;
    console.error(`FAIL: ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function parseArg(flag: string): string | null {
  const idx = process.argv.indexOf(flag);
  if (idx === -1 || idx + 1 >= process.argv.length) return null;
  return process.argv[idx + 1]!;
}

const allowDryRun = process.argv.includes("--allow-dry-run");
const receiptArg = parseArg("--receipt");
const receiptPath = receiptArg ? path.resolve(receiptArg) : path.join(process.cwd(), M699_RECEIPT_REL_PATH);
const protocolPath = path.join(process.cwd(), M699_PROTOCOL_REL_PATH);
const trainingPath = path.join(process.cwd(), M699_TRAINING_RECEIPT_REL_PATH);

check("protocol file exists", existsSync(protocolPath), protocolPath);
check("training receipt exists", existsSync(trainingPath), trainingPath);
check("held-out receipt exists", existsSync(receiptPath), receiptPath);

if (existsSync(protocolPath)) {
  const proto = JSON.parse(readFileSync(protocolPath, "utf8")) as {
    milestone: string;
    protocolSha256: string;
    frozenBeforeHeldOutSeed: boolean;
  };
  check("protocol milestone is M699", proto.milestone === M699_MILESTONE);
  check("protocol SHA matches code", proto.protocolSha256 === M699_PROTOCOL_SHA256, `${proto.protocolSha256} vs ${M699_PROTOCOL_SHA256}`);
  check("protocol frozenBeforeHeldOutSeed=true", proto.frozenBeforeHeldOutSeed === true);
}

let trainingSha = "";
if (existsSync(trainingPath)) {
  const tr = JSON.parse(readFileSync(trainingPath, "utf8")) as Record<string, unknown> & {
    receiptSha256: string;
    evidenceLabel: string;
    entries: unknown[];
  };
  const { receiptSha256, ...rest } = tr;
  trainingSha = receiptSha256;
  check("training receipt SHA valid", sha256Canonical(rest) === receiptSha256);
  check("training evidenceLabel is CPU_LIVE", tr.evidenceLabel === "CPU_LIVE");
  check("training has >= 3 entries", Array.isArray(tr.entries) && tr.entries.length >= 3);
}

if (existsSync(receiptPath)) {
  const raw = JSON.parse(readFileSync(receiptPath, "utf8")) as Record<string, unknown> & {
    milestone: string;
    isDryRun: boolean;
    evidenceLabel: string;
    protocolSha256: string;
    heldOutSeed: number;
    seedDrawnAtUtc: string;
    freezeCommitTimeUtc: string;
    seedDrawnAfterFreezeCommit: boolean;
    codeCommit: string;
    receiptSha256: string;
    ecp5BoardReadiness: string;
    physicalBoardStatus: string;
    experience: { trainingReceiptSha256: string };
    primaryVerdict: { overall: string; wins: number; inconclusive: number; failures: number; labels: string[] };
    strictVerdict: { overall: string; wins: number; inconclusive: number; failures: number; labels: string[] };
    workloads: Array<{
      workloadId: string;
      family: string;
      aa: { ok: boolean; cleanPairs: number };
      evaluations: Array<{
        arm: string;
        freeSet: string;
        costRule: string;
        label: string;
        confirmationVerdict: string | null;
      }>;
    }>;
  };
  const { receiptSha256, ...body } = raw;
  check("receipt SHA valid", sha256Canonical(body) === receiptSha256);
  check("receipt milestone is M699", raw.milestone === M699_MILESTONE);
  check("receipt evidenceLabel is CPU_LIVE", raw.evidenceLabel === "CPU_LIVE");
  check("receipt protocolSha256 matches", raw.protocolSha256 === M699_PROTOCOL_SHA256);
  check("receipt trainingReceiptSha256 matches", raw.experience?.trainingReceiptSha256 === trainingSha);
  check("ECP5 board readiness stays 0/5", String(raw.ecp5BoardReadiness).includes("0 of 5") || String(raw.ecp5BoardReadiness).includes("0/5"));
  check("physicalBoardStatus stays needs real board", String(raw.physicalBoardStatus).toLowerCase().includes("needs real board"));

  if (!allowDryRun) {
    check("receipt is not dry run", raw.isDryRun === false);
    check("codeCommit is 40-char hex", /^[0-9a-f]{40}$/.test(raw.codeCommit));
    check("seed not in M699_EXCLUDED_SEEDS", !(M699_EXCLUDED_SEEDS as readonly number[]).includes(raw.heldOutSeed));
    check("seedDrawnAfterFreezeCommit=true", raw.seedDrawnAfterFreezeCommit === true);
    check("seedDrawnAtUtc > freezeCommitTimeUtc", Date.parse(raw.seedDrawnAtUtc) > Date.parse(raw.freezeCommitTimeUtc));
  }

  check(`workload count matches scope (${M699_WORKLOAD_SCOPE.count})`, raw.workloads.length === M699_WORKLOAD_SCOPE.count);
  for (const w of raw.workloads) {
    check(`${w.workloadId} is cpu_llm_inference`, w.family === "cpu_llm_inference");
    check(`${w.workloadId} AA ok`, w.aa.ok === true && w.aa.cleanPairs >= 5);
    const primaryEval = w.evaluations.find(
      (e) => e.arm === M699_PRIMARY.shiyanArm && e.freeSet === "PRIMARY_M693_FREE_SET" && e.costRule === M699_PRIMARY.primaryCostRule,
    );
    const strictEval = w.evaluations.find(
      (e) => e.arm === M699_PRIMARY.shiyanArm && e.freeSet === "STRICT_WITH_LEVER_PARITY" && e.costRule === M699_PRIMARY.primaryCostRule,
    );
    check(`${w.workloadId} primary evaluation present & non-null confirmation`, Boolean(primaryEval && primaryEval.confirmationVerdict !== null));
    check(`${w.workloadId} strict evaluation present & non-null confirmation`, Boolean(strictEval && strictEval.confirmationVerdict !== null));
  }

  check("primaryVerdict labels match workload count", raw.primaryVerdict.labels.length === raw.workloads.length);
  check("strictVerdict labels match workload count", raw.strictVerdict.labels.length === raw.workloads.length);
}

console.log(`M699 check: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);

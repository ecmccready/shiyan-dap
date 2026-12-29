import { randomInt } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { detectHostIsa } from "@/lib/autonomous-heterogeneous-compute/m666-kernel-generator";
import {
  M667_SEARCH_BUDGET,
  detectBaselineLibraries,
  m667PolicySnapshot,
  runMeasuredKernelSearchForWorkload,
  type WorkloadMeasuredComparison,
} from "@/lib/autonomous-heterogeneous-compute/m667-measured-kernel-search";
import {
  M668_INTEGRITY_NOTE,
  M668_MILESTONE,
  M668_RECEIPT_REL_PATH,
  deriveHeldOutWorkloadsFromSeed,
  sealM668Receipt,
  type M668HeldOutReceiptBody,
} from "@/lib/autonomous-heterogeneous-compute/m668-heldout-kernel-evidence";

// STEP 1: Freeze & hash policy BEFORE drawing held-out seed
const policy = m667PolicySnapshot();
const policyCommittedAtUtc = new Date().toISOString();

// STEP 2: Draw held-out seed strictly AFTER policy hash is frozen
const heldOutSeed = randomInt(100_000_000, 999_999_999);
const seedDrawnAtUtc = new Date().toISOString();

const isa = detectHostIsa();
const libraries = detectBaselineLibraries();
let osKernel = "unknown";
try {
  osKernel = execFileSync("uname", ["-srm"], { encoding: "utf8" }).trim();
} catch {
  // ignore
}

const shapes = deriveHeldOutWorkloadsFromSeed(heldOutSeed);
console.error(`[M668] Policy committed: ${policy.policySha256} at ${policyCommittedAtUtc}`);
console.error(`[M668] Held-out seed drawn: ${heldOutSeed} at ${seedDrawnAtUtc}`);
console.error(`[M668] Evaluating ${shapes.length} held-out workloads (budget=${M667_SEARCH_BUDGET} per arm)...`);

const workloads: WorkloadMeasuredComparison[] = [];
for (let i = 0; i < shapes.length; i += 1) {
  const sh = shapes[i];
  console.error(`[M668] Running [${i + 1}/${shapes.length}] ${sh.workloadId} (batch=${sh.batchCount})...`);
  const result = runMeasuredKernelSearchForWorkload(sh, heldOutSeed + i * 7919, M667_SEARCH_BUDGET);
  console.error(
    `[M668]   bestBaseline=${result.bestBaselineId} (${result.bestBaselinePrimary.median}ms) | ` +
      `evo=${result.evolutionaryPrimary.median}ms (${result.evolutionaryVsBestBaseline.verdict}, ${result.evolutionaryVsBestBaseline.primaryDeltaPct}%) | ` +
      `rand=${result.randomPrimary.median}ms (${result.randomVsBestBaseline.verdict}, ${result.randomVsBestBaseline.primaryDeltaPct}%)`,
  );
  workloads.push(result);
}

const evoPromoted = workloads.filter((w) => w.evolutionaryVsBestBaseline.verdict === "PROMOTED").length;
const evoNotPromoted = workloads.filter((w) => w.evolutionaryVsBestBaseline.verdict === "NOT_PROMOTED").length;
const evoInconclusive = workloads.filter((w) => w.evolutionaryVsBestBaseline.verdict === "INCONCLUSIVE").length;
const randPromoted = workloads.filter((w) => w.randomVsBestBaseline.verdict === "PROMOTED").length;
const evoBeatRand = workloads.filter((w) => w.evolutionaryVsRandom.verdict === "PROMOTED").length;
const aaFalsePositives = workloads.filter((w) => w.aaTestPrimary.falsePositivePromoted).length;

const body: M668HeldOutReceiptBody = {
  milestone: M668_MILESTONE,
  evidenceClass: "MEASURED_CPU_LIVE",
  liveHardwareMeasured: true,
  substrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  integrityNote: M668_INTEGRITY_NOTE,
  rerunCommand: "npx tsx scripts/run-m668-heldout-kernel-search.ts",
  rerunDisclosure: "SINGLE_COMPLETED_HELDOUT_RUN (two prior invocations crashed before any comparison or receipt was produced: seed 952893621 missing <stddef.h> in evo.c; seed 519573668 SIGSEGV in Debian OpenBLAS 0.3.29 cblas_dgemm_batch RowMajor, switched to cblas_dgemm batched loop)",
  policy,
  policyCommittedAtUtc,
  heldOutSeed,
  seedDrawnAtUtc,
  seedDrawnAfterPolicyHash: true,
  host: {
    isa,
    libraries,
    osKernel,
  },
  summary: {
    workloadsEvaluated: workloads.length,
    evolutionaryPromotedCount: evoPromoted,
    evolutionaryNotPromotedCount: evoNotPromoted,
    evolutionaryInconclusiveCount: evoInconclusive,
    randomPromotedCount: randPromoted,
    evolutionaryBeatRandomCount: evoBeatRand,
    aaFalsePositivesCount: aaFalsePositives,
    overallOutcome:
      evoPromoted > 0
        ? `MEASURED_PROMOTION_ON_${evoPromoted}_OF_${workloads.length}_HELDOUT_WORKLOADS`
        : "NO_PROMOTED_ADVANTAGE_OVER_STRONGEST_BASELINE",
  },
  workloads,
};

const sealed = sealM668Receipt(body);
const outPath = path.join(process.cwd(), M668_RECEIPT_REL_PATH);
mkdirSync(path.dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(sealed, null, 2) + "\n", "utf8");

console.log(
  JSON.stringify(
    {
      milestone: M668_MILESTONE,
      receiptPath: M668_RECEIPT_REL_PATH,
      receiptSha256: sealed.receiptSha256,
      heldOutSeed: sealed.heldOutSeed,
      summary: sealed.summary,
    },
    null,
    2,
  ),
);
